//! The Librarian's diary inbox and live timeline. All mutations share one lock,
//! released before dispatching external rules (those may call the daemon again).
mod interpret;
mod schedule;

use super::{allocate_id, safe_write_path};
use chrono::{Days, Local, NaiveDateTime};
use interpret::Action;
use project::todo::{self, Plan, Todo};
use schedule::{Block, Instant, Reservation};
use serde::{Deserialize, Serialize};
use std::{
    io::{self, Error, ErrorKind},
    sync::atomic::{AtomicU64, Ordering},
};
use tokio::{fs, io::AsyncWriteExt, sync::Mutex};

pub static LOCK: Mutex<()> = Mutex::const_new(());
const TODOS: &str = "data/todo/stream.jsonl";
const BUSY: &str = "data/blocks.json";
const GHOSTS: &str = "data/librarian/timeline.json";
const INBOX: &str = "data/librarian/pending.json";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Settings {
    intent: Vec<String>,
    complete: Vec<String>,
    #[serde(default)]
    exclude_words: Vec<String>,
    #[serde(default)]
    exclude_starts: Vec<String>,
    #[serde(default)]
    finished: std::collections::BTreeMap<String, String>,
    reminder_minutes: u32,
    windows: Vec<schedule::Window>,
}

impl Settings {
    fn parse(s: &str) -> io::Result<Self> {
        let config: Self =
            toml::from_str(s).map_err(|e| Error::other(format!("simulation.toml: {e}")))?;
        if !(1..=60).contains(&config.reminder_minutes)
            || config
                .intent
                .iter()
                .chain(&config.complete)
                .chain(config.finished.keys())
                .chain(config.finished.values())
                .any(|p| p.trim().is_empty())
        {
            return Err(Error::other(
                "Check simulation.toml phrases and reminder_minutes (1–60)",
            ));
        }
        Ok(config)
    }
}

// Use the same path protections as the generic library API, including on reads.
// Only a missing file means empty. Never turn an IO failure into an empty stream.
async fn read(path: &str) -> io::Result<String> {
    let target = safe_write_path(path)
        .await
        .ok_or_else(|| Error::other(format!("Refused {path}")))?;
    match fs::read_to_string(target).await {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(String::new()),
        r => r,
    }
}

pub async fn replace(path: &str, content: &str) -> io::Result<()> {
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let target = safe_write_path(path)
        .await
        .ok_or_else(|| Error::other(format!("Refused {path}")))?;
    let temp = target.with_file_name(format!(
        ".sync-{}-{}",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    let mut options = fs::OpenOptions::new();
    options.create_new(true).write(true);
    #[cfg(unix)]
    options.mode(0o600);
    let mut file = options.open(&temp).await?;
    let result = async {
        file.write_all(content.as_bytes()).await?;
        file.sync_all().await?;
        fs::rename(&temp, target).await
    }
    .await;
    if result.is_err() {
        let _ = fs::remove_file(temp).await;
    }
    result
}

fn decode<T: serde::de::DeserializeOwned>(raw: &str) -> io::Result<Vec<T>> {
    if raw.is_empty() {
        Ok(vec![])
    } else {
        Ok(serde_json::from_str(raw)?)
    }
}

fn append_json(stream: &mut String, item: &impl Serialize) -> io::Result<()> {
    if !stream.is_empty() && !stream.ends_with('\n') {
        stream.push('\n')
    }
    stream.push_str(&serde_json::to_string(item)?);
    stream.push('\n');
    Ok(())
}

#[derive(Serialize, Deserialize)]
struct Entry {
    at: Instant,
    // Keep the written local time even if the computer changes time zones.
    wall: NaiveDateTime,
    offset: usize,
    text: String,
}

impl Entry {
    fn path(&self) -> String {
        format!("data/browser/{}.diary", self.wall.format("%Y-%m-%d/%H-%M"))
    }

    async fn restore(&self) -> io::Result<()> {
        let path = self.path();
        let mut raw = read(&path).await?;
        if raw.len() == self.offset {
            raw.push_str(&self.text);
            raw.push('\n');
            replace(&path, &raw).await?;
        } else if !raw
            .get(self.offset..)
            .is_some_and(|s| s.starts_with(&format!("{}\n", self.text)))
        {
            return Err(Error::other(format!(
                "Diary changed at {} in {path}",
                self.offset
            )));
        }
        Ok(())
    }
}

#[derive(Serialize)]
pub struct View {
    pub now: Instant,
    todos: Vec<Todo>,
    blocks: Vec<Block>,
    #[serde(skip)]
    messages: Vec<String>,
}

struct Model {
    todos: Vec<Todo>,
    fixed: Vec<Block>,
    reservations: String,
    last_id: u64,
    messages: Vec<String>,
}

fn key(title: &str) -> String {
    title
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

impl Model {
    fn change(&mut self, name: &str, status: &str) -> io::Result<()> {
        let id = todo::normalize_id(name);
        let normalized = key(name);
        let matches: Vec<_> = self
            .todos
            .iter()
            .filter(|t| t.is_open() && (t.id == id || key(&t.todo) == normalized))
            .collect();
        let [task] = matches.as_slice() else {
            return Err(Error::other(format!(
                "Expected one open task matching “{name}”"
            )));
        };
        let id = task.id.clone();
        todo::apply_status(&mut self.todos, &id, status).map_err(Error::other)?;
        self.messages.push(format!("{status} [{id}]"));
        Ok(())
    }

    async fn apply(&mut self, entry: &Entry, settings: &Settings) -> io::Result<()> {
        for (i, action) in interpret::interpret(&entry.text, entry.at, settings)
            .into_iter()
            .enumerate()
        {
            let source = format!("{}@{}#{}", entry.path(), entry.offset, i);
            match action {
                Action::Unclear(note) => self.messages.push(format!("Check entry: {note}")),
                Action::Report(name) => {
                    // A past observation without a unique open task is diary-only.
                    let _ = self.change(&name, todo::COMPLETED);
                }
                Action::Complete(name) => {
                    if let Err(e) = self.change(&name, todo::COMPLETED) {
                        self.messages.push(e.to_string())
                    }
                }
                Action::Busy { title, start, end } => {
                    if self
                        .fixed
                        .iter()
                        .any(|b| b.title == title && b.start == start && b.end == end)
                    {
                        continue;
                    }
                    self.last_id = self
                        .last_id
                        .checked_add(1)
                        .ok_or_else(|| Error::other("Block counter overflow"))?;
                    let row = Reservation::new(self.last_id, title, start, end, source);
                    self.fixed.push(row.block()?);
                    append_json(&mut self.reservations, &row)?;
                    self.messages.push(format!("Reserved [block-{}]", row.id));
                }
                Action::Task {
                    title,
                    minutes,
                    earliest,
                } => {
                    if self
                        .todos
                        .iter()
                        .any(|t| t.plan.as_ref().and_then(|p| p.source.as_ref()) == Some(&source))
                    {
                        continue;
                    }
                    let normalized = key(&title);
                    if let Some(task) = self
                        .todos
                        .iter_mut()
                        .find(|t| t.is_open() && key(&t.todo) == normalized)
                    {
                        let plan = task.plan.get_or_insert_with(Plan::default);
                        plan.source.get_or_insert(source);
                        plan.minutes = minutes.or(plan.minutes);
                        plan.earliest = earliest.or(plan.earliest);
                        self.messages
                            .push(format!("Linked [{}] {}", task.id, task.todo));
                        continue;
                    }
                    let id = allocate_id("todo").await?;
                    self.messages.push(format!("Added [{id}] {title}"));
                    self.todos.push(Todo {
                        id,
                        todo: title,
                        status: todo::OPEN.into(),
                        info: String::new(),
                        blocks: vec![],
                        plan: Some(Plan {
                            minutes,
                            earliest,
                            source: Some(source),
                        }),
                    });
                }
            }
        }
        Ok(())
    }

    fn command(&mut self, event: &str, text: &str, now: Instant) -> io::Result<()> {
        match event {
            "todo:done" => self.change(text, todo::COMPLETED),
            "todo:remove" => self.change(text, todo::DELETED),
            "todo:minutes" | "todo:later" => {
                let (name, value) = text.split_once(' ').unwrap_or((text, ""));
                let id = todo::normalize_id(name);
                let task = self
                    .todos
                    .iter_mut()
                    .find(|t| t.is_open() && t.id == id)
                    .ok_or_else(|| Error::other("No matching open task"))?;
                let plan = task.plan.get_or_insert_with(Plan::default);
                if event == "todo:minutes" {
                    let minutes = value
                        .parse::<u32>()
                        .ok()
                        .filter(|n| (1..=1440).contains(n))
                        .ok_or_else(|| Error::other("Enter 1–1440 minutes"))?;
                    plan.minutes = Some(minutes);
                } else {
                    let tomorrow = now.date_naive() + Days::new(1);
                    let t = schedule::local_time(tomorrow, chrono::NaiveTime::MIN)
                        .ok_or_else(|| Error::other("Ambiguous midnight"))?;
                    plan.earliest = Some(plan.earliest.unwrap_or(t).max(t));
                }
                self.messages.push(format!("Updated [{id}]"));
                Ok(())
            }
            _ => Err(Error::other("Unknown todo action")),
        }
    }
}

/// Call under LOCK. The inbox survives a crash between diary, todo and calendar
/// writes. A stable source and exact reservations make replay idempotent.
async fn project(now: Instant, inbox: &[Entry], command: Option<(&str, &str)>) -> io::Result<View> {
    for entry in inbox {
        entry.restore().await?
    }
    let cfg = read("simulation.toml").await?;
    let settings = Settings::parse(if cfg.is_empty() {
        include_str!("../../../library/simulation.toml")
    } else {
        &cfg
    })?;
    let mut stream = read(TODOS).await?;
    let original = todo::fold(&stream.lines().map(String::from).collect::<Vec<_>>());
    let reservations = read(BUSY).await?;
    let mut fixed = vec![];
    let mut last_id = 0;
    for line in reservations.lines().filter(|l| !l.trim().is_empty()) {
        let row: Reservation =
            serde_json::from_str(line).map_err(|e| Error::other(format!("blocks.json: {e}")))?;
        last_id = last_id.max(row.id);
        fixed.push(row.block()?);
    }
    let old_len = reservations.len();
    schedule::windows(&settings, now)?;
    let mut model = Model {
        todos: original.clone(),
        fixed,
        reservations,
        last_id,
        messages: vec![],
    };
    for entry in inbox {
        model.apply(entry, &settings).await?
    }
    if let Some((event, text)) = command {
        model.command(event, text, now)?
    }
    let previous = read(GHOSTS).await?;
    let ghosts = schedule::schedule(
        now,
        &settings,
        &model.todos,
        &model.fixed,
        &decode(&previous)?,
    )?;
    let mut changed = false;
    for (n, task) in model.todos.iter().enumerate() {
        if original.get(n) != Some(task) {
            append_json(&mut stream, task)?;
            changed = true
        }
    }
    if changed {
        replace(TODOS, &stream).await?
    }
    if old_len != model.reservations.len() {
        replace(BUSY, &model.reservations).await?
    }
    let next = serde_json::to_string(&ghosts)?;
    if previous != next {
        replace(GHOSTS, &next).await?
    }
    if !inbox.is_empty() {
        replace(INBOX, "[]").await?
    }
    let until = now.date_naive() + Days::new(7);
    let mut blocks = model.fixed;
    blocks.retain(|b| b.end > now && b.start.date_naive() < until);
    blocks.extend(ghosts);
    blocks.sort_by_key(|b| b.start);
    model.todos.retain(Todo::is_open);
    Ok(View {
        now,
        todos: model.todos,
        blocks,
        messages: model.messages,
    })
}

async fn pending() -> io::Result<Vec<Entry>> {
    decode(&read(INBOX).await?)
}

pub async fn refresh() -> io::Result<View> {
    project(Local::now(), &pending().await?, None).await
}

pub async fn builtin(event: &str, text: &str) -> io::Result<String> {
    let _guard = LOCK.lock().await;
    let now = Local::now();
    let mut inbox = pending().await?;
    let result = if event == "diary:add" {
        if let Some(last) = inbox.last() {
            last.restore().await?
        }
        let mut entry = Entry {
            at: now,
            wall: now.naive_local(),
            offset: 0,
            text: text.to_string(),
        };
        entry.offset = read(&entry.path()).await?.len();
        inbox.push(entry);
        replace(INBOX, &serde_json::to_string(&inbox)?).await?;
        match project(now, &inbox, None).await {
            Ok(view) => view,
            Err(e) => return Ok(format!("Saved in inbox. Sync pending: {e}\n")),
        }
    } else {
        project(now, &inbox, Some((event, text))).await?
    };
    Ok(result.messages.into_iter().map(|m| m + "\n").collect())
}

#[cfg(test)]
mod tests;
