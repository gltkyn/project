// todo: makes todos. All data goes through the librarian (todo stream).

use project::librarian::Librarian;
use project::todo::{self, COMPLETED, DELETED};
use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        print_usage();
        process::exit(1);
    }
    let lib = Librarian::open("todo").unwrap_or_else(|e| fail(&e.to_string()));

    match args[1].as_str() {
        "add" => {
            let text = args.get(2).unwrap_or_else(|| fail("Missing task description."));
            let info = args.get(3..).map(|r| r.join(" ")).unwrap_or_default();
            let t = todo::add(&lib, text, &info).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Added [{}]: {}", t.id, t.todo);
        }
        "list" => {
            let show_all = args.get(2).map(|s| s.as_str()) == Some("all");
            let items = todo::all(&lib).unwrap_or_else(|e| fail(&e.to_string()));
            let shown: Vec<_> = items.iter().filter(|t| show_all || t.is_open()).collect();
            if shown.is_empty() {
                println!("No matching tasks found.");
            }
            for t in shown {
                if t.info.is_empty() {
                    println!("{:<8} [{:<9}] {}", t.id, t.status, t.todo);
                } else {
                    println!("{:<8} [{:<9}] {} — {}", t.id, t.status, t.todo, t.info);
                }
            }
        }
        "done" => {
            let id = todo::normalize_id(args.get(2).unwrap_or_else(|| fail("Missing task id (e.g. todo-1 or 1).")));
            let t = todo::set_status(&lib, &id, COMPLETED).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Completed [{}]: {}", t.id, t.todo);
        }
        "remove" | "rm" => {
            let id = todo::normalize_id(args.get(2).unwrap_or_else(|| fail("Missing task id (e.g. todo-1 or 1).")));
            let t = todo::set_status(&lib, &id, DELETED).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Removed [{}]: {}", t.id, t.todo);
        }
        _ => print_usage(),
    }
}

fn fail(msg: &str) -> ! {
    eprintln!("Error: {msg}");
    process::exit(1);
}

fn print_usage() {
    println!("Usage:");
    println!("  todo add <task> [info]   Add a new task");
    println!("  todo list [all]          List active tasks (or all with 'all')");
    println!("  todo done <id|number>    Mark a task as Completed (its blocks turn done too)");
    println!("  todo remove <id|number>  Mark a task as Deleted");
}
