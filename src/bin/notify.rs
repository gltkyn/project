// notify: see and answer the AI's suggestions from the terminal
// (the same ones yzd shows as desktop notifications).

use project::librarian::Librarian;
use project::suggestion;
use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();
    let lib = Librarian::open("notify").unwrap_or_else(|e| fail(&e.to_string()));
    let id = || -> u64 { args.get(2).and_then(|s| s.parse().ok()).unwrap_or_else(|| fail("missing suggestion id")) };
    match args.get(1).map(|s| s.as_str()) {
        Some("list") | None => {
            let pending = suggestion::pending(&lib).unwrap_or_else(|e| fail(&e.to_string()));
            if pending.is_empty() {
                println!("No pending suggestions.");
            }
            for s in pending {
                println!("{:<4} {}", s.id, s.message);
            }
        }
        Some("accept") => {
            let s = suggestion::accept(&lib, id()).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Accepted #{}: {}", s.id, s.message);
        }
        Some("reject") => {
            let s = suggestion::reject(&lib, id()).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Rejected #{}: {}", s.id, s.message);
        }
        _ => {
            eprintln!("Usage:\n  notify [list]\n  notify accept <id>\n  notify reject <id>");
            process::exit(1);
        }
    }
}

fn fail(msg: &str) -> ! {
    eprintln!("Error: {msg}");
    process::exit(1);
}
