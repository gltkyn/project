// The AI inside yzd. It is sent every event from the librarian's log.
//
// Rule from PROJECT.md: the AI only suggests. It writes to `project::suggestion`,
// never to todos or blocks. The notifier shows the suggestion; the user decides.
//
// Diary entries are interpreted here through the user's personal dictionary
// (shelf "dictionary"). Each candidate task becomes a `CreateTodo` suggestion.

use chrono::{Local, Timelike};
use project::block;
use project::dictionary::{Dictionary, Entry as DictEntry};
use project::events::{self, Event};
use project::librarian::Librarian;
use project::suggestion::{self, Action};
use std::thread::sleep;
use std::time::Duration;

/// If true, *all* diary-derived `CreateTodo` suggestions are accepted
/// immediately. Per-entry `auto_accept` still applies on top of this.
const AUTO_ACCEPT_DIARY: bool = false;

pub struct Ai {
    lib: Librarian,
    /// Everything that ever happened. The AI knows everything.
    pub memory: Vec<Event>,
    /// Current personal dictionary; refreshed on `dict.*` events.
    dictionary: Vec<DictEntry>,
}

impl Ai {
    fn observe(&mut self, event: Event, live: bool) {
        if live && event.module != "ai" {
            if event.action.starts_with("dict.") {
                match Dictionary::all(&self.lib) {
                    Ok(d) => self.dictionary = d,
                    Err(e) => eprintln!("[ai] cannot reload dictionary: {e}"),
                }
            }
            println!("[ai] {} {}", event.module, event.action);
            if let Err(e) = self.think(&event) {
                eprintln!("[ai] {e}");
            }
        }
        self.memory.push(event);
    }

    fn think(&self, event: &Event) -> std::io::Result<()> {
        match event.action.as_str() {
            "todo.add" => self.think_todo(event),
            "diary.entry" => self.think_diary(event),
            _ => Ok(()),
        }
    }

    fn think_todo(&self, event: &Event) -> std::io::Result<()> {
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

    /// Diary → personal dictionary → CreateTodo suggestions.
    fn think_diary(&self, event: &Event) -> std::io::Result<()> {
        let Some(text) = event.data["text"].as_str() else {
            return Ok(());
        };
        let excerpt: String = text.chars().take(80).collect();
        let when = event.time.get(..16).unwrap_or(&event.time).replace('T', " ");

        for fragment in split_fragments(text) {
            let Some((resolved, auto)) = Dictionary::resolve(&self.dictionary, fragment) else {
                continue;
            };
            let info = if resolved != fragment {
                format!("from diary {when}: \"{fragment}\" → {excerpt}")
            } else {
                format!("from diary {when}: {excerpt}")
            };
            let s = suggestion::add(
                &self.lib,
                &format!("Create todo: \"{resolved}\"?"),
                Action::CreateTodo { text: resolved, info },
            )?;
            if AUTO_ACCEPT_DIARY || auto {
                suggestion::accept(&self.lib, s.id)?;
            }
        }
        Ok(())
    }
}

/// Split a diary entry into candidate fragments. No interpretation —
/// that lives in `Dictionary::resolve`.
fn split_fragments(text: &str) -> Vec<&str> {
    text.split(['\n', ';'])
        .map(|s| s.trim().trim_start_matches(['-', '*', '•', '–']).trim())
        .filter(|s| !s.is_empty())
        .collect()
}

/// Runs forever: read new events from the log every 2 seconds.
pub fn run() {
    let lib = match Librarian::open("ai") {
        Ok(lib) => lib,
        Err(e) => return eprintln!("[ai] cannot open library: {e}"),
    };
    let dictionary = Dictionary::all(&lib).unwrap_or_default();
    let mut ai = Ai { lib: lib.clone(), memory: Vec::new(), dictionary };
    let mut live = false;
    loop {
        match events::since(&lib, ai.memory.len()) {
            Ok(new) => new.into_iter().for_each(|e| ai.observe(e, live)),
            Err(e) => eprintln!("[ai] cannot read events: {e}"),
        }
        live = true;
        sleep(Duration::from_secs(2));
    }
}
