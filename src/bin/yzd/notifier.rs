// Watches the log for new AI suggestions and shows each one as a desktop
// notification with Accept / Reject (see `project::notification`).

use project::events;
use project::librarian::Librarian;
use project::notification;
use project::suggestion::Suggestion;
use std::thread::{sleep, spawn};
use std::time::Duration;

pub fn run() {
    let lib = match Librarian::open("notification") {
        Ok(lib) => lib,
        Err(e) => return eprintln!("[notification] cannot open library: {e}"),
    };
    // Start at the end of the log: older pending suggestions are in `notify list`.
    let mut seen = events::since(&lib, 0).map(|v| v.len()).unwrap_or(0);
    loop {
        match events::since(&lib, seen) {
            Ok(new) => {
                seen += new.len();
                for e in new.into_iter().filter(|e| e.action == "ai.suggest") {
                    match serde_json::from_value::<Suggestion>(e.data) {
                        Ok(s) => {
                            let lib = lib.clone();
                            spawn(move || notification::ask(&lib, &s));
                        }
                        Err(err) => eprintln!("[notification] bad suggestion: {err}"),
                    }
                }
            }
            Err(e) => eprintln!("[notification] cannot read events: {e}"),
        }
        sleep(Duration::from_secs(1));
    }
}
