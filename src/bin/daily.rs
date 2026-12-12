// daily: the list of things that come back on a schedule.
// Each morning yzd suggests adding the ones that are due to the todo list.

use project::daily;
use project::librarian::Librarian;
use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();
    let lib = Librarian::open("daily").unwrap_or_else(|e| fail(&e.to_string()));

    match args.get(1).map(|s| s.as_str()) {
        Some("list") | None => {
            let items = daily::all(&lib).unwrap_or_else(|e| fail(&e.to_string()));
            if items.is_empty() {
                println!("The daily list is empty.");
            }
            for i in items {
                println!("{:<4} {:<12} {}", i.id, i.repeat, i.text);
            }
        }
        Some("add") if args.len() >= 4 => {
            let item = daily::add(&lib, &args[2], &args[3..].join(" ")).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Added #{}: {} ({})", item.id, item.text, item.repeat);
        }
        Some("rm") => {
            let id = args.get(2).and_then(|s| s.parse().ok()).unwrap_or_else(|| fail("missing id"));
            let item = daily::remove(&lib, id).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Removed #{}: {}", item.id, item.text);
        }
        _ => {
            eprintln!(
                "Usage:\n  daily [list]\n  daily add <text> <repeat>\n  daily rm <id>\n\n\
                 repeat: daily | weekdays | weekends | mon,thu (any days) | every 3"
            );
            process::exit(1);
        }
    }
}

fn fail(msg: &str) -> ! {
    eprintln!("Error: {msg}");
    process::exit(1);
}
