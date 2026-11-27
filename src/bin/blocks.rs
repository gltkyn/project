// blocks: takes todos and boxes them inside time, so they sit on the timeline.
//
// Reads  ~/YZ/data/todos.json
// Writes ~/YZ/data/blocks.json (same JSON-lines format timeline reads,
//        plus a "todo_id" field linking the block back to its todo)

use chrono::{Duration, Local, NaiveDate};
use serde::Deserialize;
use serde_json::{Value, json};
use std::env;
use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::process;

#[derive(Deserialize)]
struct TodoFile {
    items: Vec<TodoItem>,
}

#[derive(Deserialize)]
struct TodoItem {
    id: String,
    status: String,
    todo: String,
}

fn main() {
    let args: Vec<String> = env::args().collect();
    match args.get(1).map(|s| s.as_str()) {
        Some("add") => add(&args[2..]),
        Some("list") => list(args.get(2).map(|s| s.as_str())),
        Some("remove") => remove(args.get(2)),
        _ => {
            print_usage();
            process::exit(1);
        }
    }
}

/// blocks add <todo-id> <date> <start> <duration>
fn add(args: &[String]) {
    if args.len() < 4 {
        fail("usage: blocks add <todo-id> <date> <start> <duration>");
    }
    let todo_id = normalize_id(&args[0]);
    let date = parse_date(&args[1]);
    let start = parse_time(&args[2]);
    let duration = parse_duration(&args[3]);
    let end = start + duration;
    if end > 24.0 {
        fail("block would go past midnight");
    }

    let todo = load_todos()
        .into_iter()
        .find(|t| t.id == todo_id)
        .unwrap_or_else(|| fail(&format!("no todo with id {todo_id}")));
    if todo.status == "Deleted" {
        fail(&format!("{todo_id} is deleted"));
    }

    let records = load_records();
    let date_str = date.format("%Y-%m-%d").to_string();

    for r in &records {
        if r["date"].as_str() == Some(&date_str) {
            let s = r["start_hour"].as_f64().unwrap_or(0.0);
            let e = r["end_hour"].as_f64().unwrap_or(s);
            if start < e && s < end {
                eprintln!(
                    "warning: overlaps \"{}\" ({}–{})",
                    r["title"].as_str().unwrap_or(""),
                    fmt_hour(s),
                    fmt_hour(e)
                );
            }
        }
    }

    let id = records.iter().filter_map(|r| r["id"].as_u64()).max().unwrap_or(0) + 1;
    let record = json!({
        "id": id,
        "date": date_str,
        "start_hour": start,
        "end_hour": end,
        "title": todo.todo,
        "done": todo.status == "Completed",
        "todo_id": todo.id,
    });

    let path = blocks_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap_or_else(|e| fail(&e.to_string()));
    }
    let mut file = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .unwrap_or_else(|e| fail(&e.to_string()));
    writeln!(file, "{record}").unwrap_or_else(|e| fail(&e.to_string()));

    println!(
        "Block {id}: {} on {date_str} {}–{}",
        todo.todo,
        fmt_hour(start),
        fmt_hour(end)
    );
}

/// blocks list [date]   (default: today)
fn list(date: Option<&str>) {
    let date_str = parse_date(date.unwrap_or("today")).format("%Y-%m-%d").to_string();
    let mut day: Vec<Value> = load_records()
        .into_iter()
        .filter(|r| r["date"].as_str() == Some(&date_str))
        .collect();
    day.sort_by(|a, b| {
        a["start_hour"].as_f64().unwrap_or(0.0)
            .total_cmp(&b["start_hour"].as_f64().unwrap_or(0.0))
    });

    if day.is_empty() {
        println!("No blocks on {date_str}.");
        return;
    }
    for r in day {
        let s = r["start_hour"].as_f64().unwrap_or(0.0);
        let e = r["end_hour"].as_f64().unwrap_or(s);
        println!(
            "{:<4} {}–{}  {:<8} {}{}",
            r["id"].as_u64().unwrap_or(0),
            fmt_hour(s),
            fmt_hour(e),
            r["todo_id"].as_str().unwrap_or("-"),
            r["title"].as_str().unwrap_or(""),
            if r["done"].as_bool().unwrap_or(false) { "  ✓" } else { "" }
        );
    }
}

/// blocks remove <block-id>
fn remove(id: Option<&String>) {
    let id: u64 = id
        .and_then(|s| s.parse().ok())
        .unwrap_or_else(|| fail("usage: blocks remove <block-id>"));
    let records = load_records();
    let before = records.len();
    let kept: Vec<Value> = records.into_iter().filter(|r| r["id"].as_u64() != Some(id)).collect();
    if kept.len() == before {
        fail(&format!("no block with id {id}"));
    }
    let body: String = kept.iter().map(|r| format!("{r}\n")).collect();
    fs::write(blocks_path(), body).unwrap_or_else(|e| fail(&e.to_string()));
    println!("Removed block {id}.");
}

// ---------- data ----------

fn data_dir() -> PathBuf {
    let home = env::var_os("HOME").unwrap_or_else(|| fail("HOME is not set"));
    PathBuf::from(home).join("YZ/data")
}

fn blocks_path() -> PathBuf {
    data_dir().join("blocks.json")
}

fn load_todos() -> Vec<TodoItem> {
    let path = data_dir().join("todos.json");
    let text = fs::read_to_string(&path).unwrap_or_else(|_| fail("no todos.json yet — add a todo first"));
    serde_json::from_str::<TodoFile>(&text)
        .unwrap_or_else(|e| fail(&format!("invalid todos.json: {e}")))
        .items
}

fn load_records() -> Vec<Value> {
    match fs::read_to_string(blocks_path()) {
        Ok(text) => text
            .lines()
            .filter(|l| !l.trim().is_empty())
            .enumerate()
            .map(|(i, l)| {
                serde_json::from_str(l)
                    .unwrap_or_else(|e| fail(&format!("invalid blocks.json line {}: {e}", i + 1)))
            })
            .collect(),
        Err(_) => Vec::new(),
    }
}

// ---------- parsing ----------

fn normalize_id(input: &str) -> String {
    if input.starts_with("todo-") { input.to_string() } else { format!("todo-{input}") }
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

/// HH:MM or HH  → hour as f64
fn parse_time(s: &str) -> f64 {
    let (h, m) = s.split_once(':').unwrap_or((s, "0"));
    let h: f64 = h.parse().unwrap_or_else(|_| fail(&format!("bad time: {s}")));
    let m: f64 = m.parse().unwrap_or_else(|_| fail(&format!("bad time: {s}")));
    if !(0.0..24.0).contains(&h) || !(0.0..60.0).contains(&m) {
        fail(&format!("bad time: {s}"));
    }
    h + m / 60.0
}

/// 90m | 1h | 1h30m | 1.5  → hours as f64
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
    if hours < 0.25 { fail("minimum block is 15 minutes") }
    hours
}

fn fmt_hour(h: f64) -> String {
    let mins = (h * 60.0).round() as u32;
    format!("{:02}:{:02}", mins / 60, mins % 60)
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
    eprintln!("      duration: 90m | 1h | 1h30m | 1.5");
    eprintln!("  blocks list [date]");
    eprintln!("  blocks remove <block-id>");
}
