// Shows each new AI suggestion as a desktop notification with
// Accept / Reject (see `project::notification`).

use project::events::Event;
use project::librarian::Librarian;
use project::notification;
use project::suggestion::Suggestion;
use std::thread::spawn;

/// Called for every new event; only suggestions are shown.
pub fn show(lib: &Librarian, event: &Event) {
    if event.action != "ai.suggest" {
        return;
    }
    match serde_json::from_value::<Suggestion>(event.data.clone()) {
        Ok(s) => {
            let lib = lib.clone();
            spawn(move || notification::ask(&lib, &s));
        }
        Err(err) => eprintln!("[notification] bad suggestion: {err}"),
    }
}
