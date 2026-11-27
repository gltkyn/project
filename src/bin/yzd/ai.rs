// The AI inside yzd. It is sent every event from the librarian's log.
//
// For now it only collects and prints what it sees. The real model plugs in
// at `Ai::observe`. Rule from PROJECT.md: the AI only suggests — it writes to
// `project::suggestion`, never to todos or blocks directly.

use project::events::{self, Event};
use project::librarian::Librarian;
use std::thread::sleep;
use std::time::Duration;

pub struct Ai {
    /// Everything that ever happened. The AI knows everything.
    pub memory: Vec<Event>,
}

impl Ai {
    fn observe(&mut self, event: Event) {
        println!("[ai] {} {} {}", event.time, event.module, event.action);
        // TODO: think about the event; when useful:
        // project::suggestion::add(&lib, json!({ "kind": "place_todo", "todo_id": ..., "at": ... }))
        self.memory.push(event);
    }
}

/// Runs forever: read new events from the log every 2 seconds.
pub fn run() {
    let lib = match Librarian::open("ai") {
        Ok(lib) => lib,
        Err(e) => return eprintln!("[ai] cannot open library: {e}"),
    };
    let mut ai = Ai { memory: Vec::new() };
    loop {
        match events::since(&lib, ai.memory.len()) {
            Ok(new) => new.into_iter().for_each(|e| ai.observe(e)),
            Err(e) => eprintln!("[ai] cannot read events: {e}"),
        }
        sleep(Duration::from_secs(2));
    }
}
