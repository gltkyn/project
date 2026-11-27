// The AI inside yzd. It is sent every event from the librarian's log.
//
// Rule from PROJECT.md: the AI only suggests. It writes to `project::suggestion`,
// never to todos or blocks. The notifier shows the suggestion; the user decides.
//
// The thinking is a placeholder rule for now: when a new todo arrives, suggest
// a free hour today. Replace `Ai::think` with the real model.

use chrono::{Local, Timelike};
use project::block;
use project::events::{self, Event};
use project::librarian::Librarian;
use project::suggestion::{self, Action};
use std::thread::sleep;
use std::time::Duration;

pub struct Ai {
    lib: Librarian,
    /// Everything that ever happened. The AI knows everything.
    pub memory: Vec<Event>,
}

impl Ai {
    fn observe(&mut self, event: Event, live: bool) {
        // Old events are memory; only new ones are reacted to.
        if live && event.module != "ai" {
            println!("[ai] {} {}", event.module, event.action);
            if let Err(e) = self.think(&event) {
                eprintln!("[ai] {e}");
            }
        }
        self.memory.push(event);
    }

    fn think(&self, event: &Event) -> std::io::Result<()> {
        if event.action != "todo.add" {
            return Ok(());
        }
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
}

/// Runs forever: read new events from the log every 2 seconds.
pub fn run() {
    let lib = match Librarian::open("ai") {
        Ok(lib) => lib,
        Err(e) => return eprintln!("[ai] cannot open library: {e}"),
    };
    let mut ai = Ai { lib: lib.clone(), memory: Vec::new() };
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
