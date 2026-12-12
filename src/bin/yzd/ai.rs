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
use project::events::Event;
use project::librarian::Librarian;
use project::suggestion::{self, Action};
use project::todo;
use std::collections::{BTreeSet, HashMap};
use std::io;

/// Timeline rails a rule may write to. A new rail is a new name here.
const TRACKS: [&str; 2] = ["location", "activity"];

pub struct Ai {
    lib: Librarian,
    /// Everything that ever happened. The AI knows everything.
    pub memory: Vec<Event>,
}

impl Ai {
    pub fn new(lib: Librarian) -> Self {
        Ai { lib, memory: Vec::new() }
    }

    pub fn observe(&mut self, event: Event, live: bool) {
        if live && event.module != "ai" {
            println!("[ai] {} {}", event.module, event.action);
            if let Err(e) = self.think(&event) {
                eprintln!("[ai] {e}");
            }
        }
        self.memory.push(event);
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
