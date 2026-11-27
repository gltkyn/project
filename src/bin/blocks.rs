// blocks: todo in, block out. Reads the todo stream and writes the block
// stream, both through the librarian. The time view picks blocks up from there.

use chrono::{Duration, Local, NaiveDate};
use project::block;
use project::librarian::Librarian;
use project::todo;
use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();
    let lib = Librarian::open("blocks").unwrap_or_else(|e| fail(&e.to_string()));
    match args.get(1).map(|s| s.as_str()) {
        Some("add") => add(&lib, &args[2..]),
        Some("list") => list(&lib, args.get(2).map(|s| s.as_str())),
        Some("remove") => {
            let id: u64 = args
                .get(2)
                .and_then(|s| s.parse().ok())
                .unwrap_or_else(|| fail("usage: blocks remove <block-id>"));
            let b = block::remove(&lib, id).unwrap_or_else(|e| fail(&e.to_string()));
            println!("Removed block {}: {}", b.id, b.title);
        }
        _ => {
            print_usage();
            process::exit(1);
        }
    }
}

/// blocks add <todo-id> <date> <start> <duration>
fn add(lib: &Librarian, args: &[String]) {
    if args.len() < 4 {
        fail("usage: blocks add <todo-id> <date> <start> <duration>");
    }
    let todo_id = todo::normalize_id(&args[0]);
    let day = parse_date(&args[1]);
    let start = parse_time(&args[2]);
    let end = start + parse_duration(&args[3]);
    let date = day.format("%Y-%m-%d").to_string();

    for b in block::all(lib).unwrap_or_else(|e| fail(&e.to_string())) {
        if b.overlaps(&date, start, end) {
            eprintln!("warning: overlaps \"{}\" ({}–{})", b.title, fmt_hour(b.start_hour), fmt_hour(b.end_hour));
        }
    }

    let b = block::from_todo(lib, &todo_id, day, start, end).unwrap_or_else(|e| fail(&e.to_string()));
    println!("Block {}: {} on {} {}–{}", b.id, b.title, b.date, fmt_hour(b.start_hour), fmt_hour(b.end_hour));
}

/// blocks list [date]   (default: today)
fn list(lib: &Librarian, date: Option<&str>) {
    let day = parse_date(date.unwrap_or("today"));
    let blocks = block::on_day(lib, day).unwrap_or_else(|e| fail(&e.to_string()));
    if blocks.is_empty() {
        println!("No blocks on {}.", day.format("%Y-%m-%d"));
    }
    for b in blocks {
        println!(
            "{:<4} {}–{}  {:<8} {}{}",
            b.id,
            fmt_hour(b.start_hour),
            fmt_hour(b.end_hour),
            b.todo_id.as_deref().unwrap_or("-"),
            b.title,
            if b.done { "  ✓" } else { "" }
        );
    }
}

/// today | tomorrow | +N | YYYY-MM-DD
fn parse_date(s: &str) -> NaiveDate {
    let today = Local::now().date_naive();
    match s {
        "today" => today,
        "tomorrow" => today + Duration::days(1),
        _ if s.starts_with('+') => {
            let n: i64 = s[1..].parse().unwrap_or_else(|_| fail(&format!("bad date: {s}")));
            today + Duration::days(n)
        }
        _ => NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap_or_else(|_| fail(&format!("bad date: {s}"))),
    }
}

/// HH:MM or HH
fn parse_time(s: &str) -> f64 {
    let (h, m) = s.split_once(':').unwrap_or((s, "0"));
    let h: f64 = h.parse().unwrap_or_else(|_| fail(&format!("bad time: {s}")));
    let m: f64 = m.parse().unwrap_or_else(|_| fail(&format!("bad time: {s}")));
    if !(0.0..24.0).contains(&h) || !(0.0..60.0).contains(&m) {
        fail(&format!("bad time: {s}"));
    }
    h + m / 60.0
}

/// 90m | 1h | 1h30m | 1.5
fn parse_duration(s: &str) -> f64 {
    let bad = || -> ! { fail(&format!("bad duration: {s}")) };
    let hours = if let Ok(h) = s.parse::<f64>() {
        h
    } else {
        let (h, rest) = match s.split_once('h') {
            Some((h, rest)) => (h.parse::<f64>().unwrap_or_else(|_| bad()), rest),
            None => (0.0, s),
        };
        let m = match rest.strip_suffix('m') {
            Some(m) if !m.is_empty() => m.parse::<f64>().unwrap_or_else(|_| bad()),
            None if rest.is_empty() => 0.0,
            _ => bad(),
        };
        h + m / 60.0
    };
    if hours < 0.25 {
        fail("minimum block is 15 minutes")
    }
    hours
}

fn fmt_hour(h: f64) -> String {
    let mins = (h * 60.0).round() as u32;
    format!("{:02}:{:02}", (mins / 60) % 24, mins % 60)
}

fn fail(msg: &str) -> ! {
    eprintln!("Error: {msg}");
    process::exit(1);
}

fn print_usage() {
    eprintln!("Usage:");
    eprintln!("  blocks add <todo-id> <date> <start> <duration>");
    eprintln!("      date:     today | tomorrow | +N | YYYY-MM-DD");
    eprintln!("      start:    HH:MM or HH");
    eprintln!("      duration: 90m | 1h | 1h30m | 1.5   (may cross midnight)");
    eprintln!("  blocks list [date]");
    eprintln!("  blocks remove <block-id>");
}
