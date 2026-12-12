// The AI inside yzd. It is sent every event from the librarian's log.
//
// Rule from PROJECT.md: the AI only suggests. It writes to `project::suggestion`,
// never to todos or blocks. The notifier shows the suggestion; the user decides.
//
// Diary entries are interpreted through the hand-written rules in
// ~/YZ/data/rules/rules.toml (see rules.example.toml).

use crate::rules::{self, Fired, Rules};
use chrono::{Local, Timelike};
use project::block;
use project::daily;
use project::events::Event;
use project::librarian::Librarian;
use project::suggestion::{self, Action};
use project::todo;
use serde_json::json;
use std::collections::{BTreeSet, HashMap};
use std::io;

/// Timeline rails a rule may write to. A new rail is a new name here.
const TRACKS: [&str; 2] = ["location", "activity"];

/// Once a day, from this hour on, the AI picks one open todo at random and
/// suggests doing it tomorrow.
const DAILY_PICK_HOUR: u32 = 18;
/// From this hour on, the AI suggests the day's items from the daily list.
const DAILY_LIST_HOUR: u32 = 6;
/// The hours of tomorrow it may put that todo into.
const WAKING_HOURS: std::ops::Range<u32> = 9..22;

pub struct Ai {
    lib: Librarian,
    /// Everything that ever happened. The AI knows everything.
    pub memory: Vec<Event>,
    /// The last day (YYYY-MM-DD) a daily pick was made, also across restarts.
    picked: String,
    /// The last day the daily list was checked. Cleared when an item is added.
    daily_checked: String,
}

impl Ai {
    pub fn new(lib: Librarian) -> Self {
        Ai { lib, memory: Vec::new(), picked: String::new(), daily_checked: String::new() }
    }

    pub fn observe(&mut self, event: Event, live: bool) {
        if live && event.module != "ai" {
            println!("[ai] {} {}", event.module, event.action);
            if let Err(e) = self.think(&event) {
                eprintln!("[ai] {e}");
            }
        }
        if event.action == "daily.add" {
            self.daily_checked.clear();
        }
        if event.action == "ai.daily_pick" {
            self.picked = event.data["date"].as_str().unwrap_or_default().to_string();
        }
        self.memory.push(event);
    }

    /// Called once a second by yzd, for what happens with time and not with an event.
    pub fn tick(&mut self) {
        if let Err(e) = self.daily_list() {
            eprintln!("[ai] {e}");
        }
        if let Err(e) = self.daily_pick() {
            eprintln!("[ai] {e}");
        }
    }

    /// Items of the daily list that are due today become "add this todo?" suggestions.
    fn daily_list(&mut self) -> io::Result<()> {
        let now = Local::now();
        let today = now.date_naive();
        let day = today.format("%Y-%m-%d").to_string();
        if now.hour() < DAILY_LIST_HOUR || self.daily_checked == day {
            return Ok(());
        }
        // Set first, so an error is shown once and not every second.
        self.daily_checked = day.clone();
        let open: Vec<String> =
            todo::all(&self.lib)?.into_iter().filter(|t| t.is_open()).map(|t| t.todo.to_lowercase()).collect();
        for item in daily::all(&self.lib)? {
            if !daily::is_due(&item, today) {
                continue;
            }
            daily::mark(&self.lib, item.id, &day)?;
            // Yesterday's is still open: don't pile up a copy.
            if open.contains(&item.text.to_lowercase()) {
                continue;
            }
            let message = format!("Add daily todo \"{}\"?", item.text);
            let action = Action::CreateTodo { text: item.text.clone(), info: format!("daily list: {}", item.repeat) };
            suggestion::add(&self.lib, &message, action)?;
        }
        Ok(())
    }

    /// One random open todo a day, suggested for tomorrow. Accepting it makes a block.
    fn daily_pick(&self) -> io::Result<()> {
        let now = Local::now();
        let today = now.format("%Y-%m-%d").to_string();
        if now.hour() < DAILY_PICK_HOUR || self.picked == today {
            return Ok(());
        }
        let tomorrow = now.date_naive().succ_opt().ok_or_else(|| io::Error::other("no tomorrow"))?;
        let date = tomorrow.format("%Y-%m-%d").to_string();
        let blocks = block::all(&self.lib)?;
        let pending = suggestion::pending(&self.lib)?;
        // Not todos that already have a block or a waiting suggestion.
        let candidates: Vec<todo::Todo> = todo::all(&self.lib)?
            .into_iter()
            .filter(|t| t.is_open())
            .filter(|t| !blocks.iter().any(|b| b.todo_id.as_deref() == Some(t.id.as_str())))
            .filter(|t| !pending.iter().any(|s| matches!(&s.action, Action::PlaceTodo { todo_id, .. } if *todo_id == t.id)))
            .collect();
        let free = WAKING_HOURS
            .map(|h| h as f64)
            .find(|&h| !blocks.iter().any(|b| b.overlaps(&date, h, h + 1.0)));
        let mut pick = None;
        if let (false, Some(h)) = (candidates.is_empty(), free) {
            let todo = &candidates[random(candidates.len())];
            let message = format!("Do \"{}\" tomorrow at {:02}:00–{:02}:00?", todo.todo, h as u32, h as u32 + 1);
            let action = Action::PlaceTodo { todo_id: todo.id.clone(), date, start_hour: h, end_hour: h + 1.0 };
            suggestion::add(&self.lib, &message, action)?;
            pick = Some(todo.id.clone());
        }
        // Logged even with no pick, so it is tried once a day and not once a second.
        self.lib.log("ai.daily_pick", json!({ "date": today, "todo_id": pick }))
    }

    fn think(&self, event: &Event) -> io::Result<()> {
        match event.action.as_str() {
            "todo.add" => self.think_todo(event),
            "diary.entry" => self.think_diary(event),
            _ => Ok(()),
        }
    }

    fn think_todo(&self, event: &Event) -> io::Result<()> {
        let (Some(todo_id), Some(title)) = (event.data["id"].as_str(), event.data["todo"].as_str()) else {
            return Ok(());
        };
        let now = Local::now();
        let today = block::on_day(&self.lib, now.date_naive())?;
        let date = now.format("%Y-%m-%d").to_string();
        let free = (now.hour() + 1..23)
            .map(|h| h as f64)
            .find(|&h| !today.iter().any(|b| b.overlaps(&date, h, h + 1.0)));
        if let Some(h) = free {
            suggestion::add(
                &self.lib,
                &format!("Put \"{title}\" today at {:02}:00–{:02}:00?", h as u32, h as u32 + 1),
                Action::PlaceTodo { todo_id: todo_id.to_string(), date, start_hour: h, end_hour: h + 1.0 },
            )?;
        }
        Ok(())
    }

    /// Diary → rules.toml → suggestions.
    fn think_diary(&self, event: &Event) -> io::Result<()> {
        let Some(text) = event.data["text"].as_str() else {
            return Ok(());
        };
        match self.load_rules() {
            Ok(rules) => {
                // Todos already suggested as done for this entry, so two rules don't ask twice.
                let mut done = BTreeSet::new();
                for fired in rules::run(&rules, text) {
                    self.suggest(fired, &event.time, text, &mut done)?;
                }
            }
            // yzd may have no terminal, so a typo in the file is shown to the user.
            Err(e) => {
                suggestion::add(&self.lib, &format!("rules.toml: {e}"), Action::Message)?;
            }
        }
        Ok(())
    }

    /// Read again for every entry, so edits to the file apply at once.
    fn load_rules(&self) -> io::Result<Rules> {
        if !self.lib.list_notes("rules")?.iter().any(|n| n == "rules.toml") {
            return Ok(Rules::new());
        }
        let text = self.lib.read_note("rules", "rules.toml")?;
        let mut file: HashMap<String, Rules> = toml::from_str(&text).map_err(io::Error::other)?;
        Ok(file.remove("rules").unwrap_or_default())
    }

    /// The outputs a rule can point to. A new kind of output is a new arm here.
    fn suggest(&self, fired: Fired, time: &str, entry: &str, done: &mut BTreeSet<String>) -> io::Result<()> {
        let Fired { kind, text, sentence } = fired;
        let clock = time.get(11..16).unwrap_or(time);
        if TRACKS.contains(&kind.as_str()) {
            let message = format!("Add {kind} \"{text}\" to the timeline at {clock}?");
            let action = Action::Track { track: kind, name: text, start: time.to_string() };
            suggestion::add(&self.lib, &message, action)?;
        } else if kind == "done" {
            // Only open todos that match the sentence; with none, say nothing.
            let open: Vec<(String, String)> =
                todo::all(&self.lib)?.into_iter().filter(|t| t.is_open()).map(|t| (t.id, t.todo)).collect();
            for id in rules::matching_todos(&sentence, &open) {
                if done.insert(id.to_string()) {
                    let title = open.iter().find(|(i, _)| i == id).map_or(id, |(_, t)| t.as_str());
                    let message = format!("Mark \"{title}\" done?");
                    suggestion::add(&self.lib, &message, Action::MarkDone { todo_id: id.to_string() })?;
                }
            }
        } else if kind == "todo" {
            let excerpt: String = entry.chars().take(80).collect();
            let message = format!("Create todo: \"{text}\"?");
            let info = format!("from diary {clock}: {excerpt}");
            suggestion::add(&self.lib, &message, Action::CreateTodo { text, info })?;
        } else {
            let message = format!("rules.toml: unknown kind \"{kind}\"");
            suggestion::add(&self.lib, &message, Action::Message)?;
        }
        Ok(())
    }
}

/// 0..n, from the standard library's randomly seeded hasher (no extra crate).
fn random(n: usize) -> usize {
    use std::hash::{BuildHasher, Hasher};
    (std::collections::hash_map::RandomState::new().build_hasher().finish() % n as u64) as usize
}
