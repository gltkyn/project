// dict: manage the personal dictionary the AI uses to interpret diary entries.

use project::dictionary::{self, Dictionary, Entry, Kind};
use project::librarian::Librarian;
use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();
    let lib = Librarian::open("dict").unwrap_or_else(|e| fail(&e.to_string()));

    match args.get(1).map(|s| s.as_str()) {
        Some("list") | None => list(&lib),
        Some("add") => add(&lib, &args[2..]),
        Some("remove") | Some("rm") => remove(&lib, &args[2..]),
        Some("edit") => edit(&lib, &args[2..]),
        _ => {
            print_usage();
            process::exit(1);
        }
    }
}

fn list(lib: &Librarian) {
    let entries = Dictionary::all(lib).unwrap_or_else(|e| fail(&e.to_string()));
    if entries.is_empty() {
        println!("Dictionary is empty.");
        return;
    }
    for e in entries {
        let auto = if e.auto_accept { "  [auto]" } else { "" };
        match e.kind {
            Kind::Expand => println!("{:<4} expand  {:<20} → {}{}", e.id, e.trigger, e.expansion, auto),
            Kind::Ignore => println!("{:<4} ignore  {}{}", e.id, e.trigger, auto),
            Kind::Pin => println!("{:<4} pin     {}{}", e.id, e.trigger, auto),
        }
    }
}

fn add(lib: &Librarian, args: &[String]) {
    let auto = args.iter().any(|a| a == "--auto");
    let rest: Vec<&String> = args.iter().filter(|a| *a != "--auto").collect();
    if rest.len() < 2 {
        fail("usage: dict add <expand|ignore|pin> <trigger> [expansion] [--auto]");
    }
    let kind = match rest[0].as_str() {
        "expand" => Kind::Expand,
        "ignore" => Kind::Ignore,
        "pin" => Kind::Pin,
        k => fail(&format!("unknown kind: {k}")),
    };
    let trigger = rest[1].to_string();
    let expansion = if kind == Kind::Expand {
        rest.get(2).map(|s| s.to_string())
            .unwrap_or_else(|| fail("expand needs an expansion"))
    } else {
        String::new()
    };
    let entry = Entry { id: 0, kind, trigger, expansion, auto_accept: auto };
    let e = Dictionary::add(lib, entry).unwrap_or_else(|e| fail(&e.to_string()));
    println!("Added entry {}.", e.id);
}

fn remove(lib: &Librarian, args: &[String]) {
    let id: u64 = args.get(0).and_then(|s| s.parse().ok())
        .unwrap_or_else(|| fail("usage: dict remove <id>"));
    let e = Dictionary::remove(lib, id).unwrap_or_else(|e| fail(&e.to_string()));
    println!("Removed entry {} ({}).", e.id, e.trigger);
}

fn edit(lib: &Librarian, args: &[String]) {
    let id: u64 = args.get(0).and_then(|s| s.parse().ok())
        .unwrap_or_else(|| fail("usage: dict edit <id> [trigger] [expansion] [--auto|--no-auto]"));
    let mut e = Dictionary::all(lib).unwrap_or_else(|e| fail(&e.to_string()))
        .into_iter().find(|x| x.id == id)
        .unwrap_or_else(|| fail(&format!("no entry {id}")));
    if let Some(t) = args.get(1) { e.trigger = t.clone(); }
    if e.kind == Kind::Expand {
        if let Some(x) = args.get(2) { e.expansion = x.clone(); }
    }
    if args.iter().any(|a| a == "--auto") { e.auto_accept = true; }
    if args.iter().any(|a| a == "--no-auto") { e.auto_accept = false; }
    let e = Dictionary::update(lib, e).unwrap_or_else(|e| fail(&e.to_string()));
    println!("Updated entry {}.", e.id);
}

fn fail(msg: &str) -> ! {
    eprintln!("Error: {msg}");
    process::exit(1);
}

fn print_usage() {
    eprintln!("Usage:");
    eprintln!("  dict list");
    eprintln!("  dict add <expand|ignore|pin> <trigger> [expansion] [--auto]");
    eprintln!("  dict remove <id>");
    eprintln!("  dict edit <id> [trigger] [expansion] [--auto|--no-auto]");
}
