// The AI inside yzd. It is sent every event from the librarian's log.
//
// Rule from PROJECT.md: the AI only suggests. It writes to `project::suggestion`,
// never to todos or blocks. The notifier shows the suggestion; the user decides.
//
// What to suggest is not decided here: it comes from rules.toml (see rules.rs).

use crate::rules::{On, Outcome, Place, Rules, What};
use chrono::{Local, Timelike};
use project::block;
use project::events::{self, Event};
use project::librarian::Librarian;
use project::suggestion::{self, Action};
use std::io;
use std::thread::sleep;
use std::time::Duration;

pub struct Ai {
    lib: Librarian,
    /// Everything that ever happened. The AI knows everything.
    pub memory: Vec<Event>,
}

impl Ai {
    fn observe(&mut self, event: Event, live: bool) {
        if live && event.module != "ai" {
            println!("[ai] {} {}", event.module, event.action);
            if let Err(e) = self.think(&event) {
                eprintln!("[ai] {e}");
            }
        }
        self.memory.push(event);
    }

    fn think(&self, event: &Event) -> io::Result<()> {
        let on = match event.action.as_str() {
            "todo.add" => On::Todo,
            "diary.entry" => On::Diary,
            _ => return Ok(()),
        };
        let rules = match Rules::load(&self.lib) {
            Ok(rules) => rules,
            // Shown to the user, since yzd's own output is often hidden.
            Err(e) => return self.suggest(&format!("rules.toml: {e}"), Action::Message, false),
        };
        match on {
            On::Todo => self.think_todo(&rules, event),
            On::Diary => self.think_diary(&rules, event),
        }
    }

    fn think_todo(&self, rules: &Rules, event: &Event) -> io::Result<()> {
        let (Some(id), Some(title)) = (event.data["id"].as_str(), event.data["todo"].as_str()) else {
            return Ok(());
        };
        for Outcome { what, auto } in rules.apply(On::Todo, title) {
            match what {
                What::Place(p) => self.suggest_place(id, title, p, auto)?,
                What::Message(m) => self.suggest(&m, Action::Message, auto)?,
                What::Todo(_) => {} // would loop
            }
        }
        Ok(())
    }

    /// The first free whole-hour slot left today.
    fn suggest_place(&self, id: &str, title: &str, p: Place, auto: bool) -> io::Result<()> {
        let now = Local::now();
        let today = block::on_day(&self.lib, now.date_naive())?;
        let date = now.format("%Y-%m-%d").to_string();
        let Some(last) = p.until.checked_sub(p.hours) else {
            return Ok(());
        };
        let free = ((now.hour() + 1).max(p.from)..=last).find(|&h| {
            !today.iter().any(|b| b.overlaps(&date, h as f64, (h + p.hours) as f64))
        });
        let Some(h) = free else {
            return Ok(());
        };
        self.suggest(
            &format!("Put \"{title}\" today at {h:02}:00–{:02}:00?", h + p.hours),
            Action::PlaceTodo {
                todo_id: id.to_string(),
                date,
                start_hour: h as f64,
                end_hour: (h + p.hours) as f64,
            },
            auto,
        )
    }

    /// Diary → fragments → rules → suggestions.
    fn think_diary(&self, rules: &Rules, event: &Event) -> io::Result<()> {
        let Some(text) = event.data["text"].as_str() else {
            return Ok(());
        };
        let excerpt: String = text.chars().take(80).collect();
        let when = event.time.get(..16).unwrap_or(&event.time).replace('T', " ");

        for fragment in rules.split(text) {
            for Outcome { what, auto } in rules.apply(On::Diary, fragment) {
                match what {
                    What::Todo(todo) => {
                        let info = if todo != fragment {
                            format!("from diary {when}: \"{fragment}\" → {excerpt}")
                        } else {
                            format!("from diary {when}: {excerpt}")
                        };
                        self.suggest(
                            &format!("Create todo: \"{todo}\"?"),
                            Action::CreateTodo { text: todo, info },
                            auto || rules.diary.auto_accept_all,
                        )?;
                    }
                    What::Message(m) => self.suggest(&m, Action::Message, auto)?,
                    What::Place(_) => {} // nothing to place yet
                }
            }
        }
        Ok(())
    }

    fn suggest(&self, message: &str, action: Action, auto: bool) -> io::Result<()> {
        let s = suggestion::add(&self.lib, message, action)?;
        if auto {
            suggestion::accept(&self.lib, s.id)?;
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
