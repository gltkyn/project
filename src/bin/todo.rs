use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process;

// TODO: add a status struct

#[derive(Serialize, Deserialize, Debug)]
struct TodoFile {
    version: u32,
    items: Vec<TodoItem>,
}

#[derive(Serialize, Deserialize, Debug)]
struct TodoItem {
    id: String,
    status: String,
    todo: String,
    info: String,
}

fn main() {
    let args: Vec<String> = env::args().collect();

    if args.len() < 2 {
        print_usage();
        process::exit(1);
    }

    let path = resolve_todo_path();
    let mut data = load_todos(&path);

    match args[1].as_str() {
        "add" => {
            if args.len() < 3 {
                eprintln!("Error: Missing task description.");
                process::exit(1);
            }
            let todo_text = args[2].clone();
            let info_text = if args.len() > 3 {
                args[3..].join(" ")
            } else {
                String::new()
            };
            let next_id = next_todo_id(&data.items);
            data.items.push(TodoItem {
                id: next_id.clone(),
                status: "Todo".to_string(),
                todo: todo_text.clone(),
                info: info_text,
            });
            save_todos(&path, &data);
            println!("Added [{}]: {}", next_id, todo_text);
        }
        "list" => {
            let show_all = args.get(2).map(|s| s.as_str()) == Some("all");
            list_todos(&data.items, show_all);
        }
        "done" => {
            if args.len() < 3 {
                eprintln!("Error: Missing task id (e.g. todo-1 or 1).");
                process::exit(1);
            }
            let target = normalize_id(&args[2]);
            let completed = match data.items.iter_mut().find(|item| item.id == target) {
                Some(item) => {
                    item.status = "Completed".to_string();
                    println!("Completed [{}]: {}", item.id, item.todo);
                    true
                }
                None => false,
            };
            if completed {
                save_todos(&path, &data);
            } else {
                eprintln!("Error: Task '{}' not found.", target);
                process::exit(1);
            }
        }
        "remove" | "rm"=> {
            if args.len() < 3 {
                eprintln!("Error: Missing task id (e.g. todo-1 or 1).");
                process::exit(1);
            }
            let target = normalize_id(&args[2]);
            let removed = match data.items.iter_mut().find(|item| item.id == target) {
                Some(item) => {
                    item.status = "Deleted".to_string();
                    println!("Removed [{}]: {}", item.id, item.todo);
                    true
                }
                None => false,
            };
            if removed {
                save_todos(&path, &data);
            } else {
                eprintln!("Error: Task '{}' not found.", target);
                process::exit(1);
            }
        }
        _ => print_usage(),
    }
}

fn resolve_todo_path() -> PathBuf {
    let home = env::var_os("HOME").unwrap_or_else(|| {
        eprintln!("Error: HOME environment variable is not set.");
        process::exit(1);
    });
    PathBuf::from(home).join("YZ/data/todos.json")
}

fn load_todos(path: &PathBuf) -> TodoFile {
    if !path.exists() {
        return TodoFile {
            version: 1,
            items: Vec::new(),
        };
    }

    let content = fs::read_to_string(path).unwrap_or_else(|e| {
        eprintln!("Error reading {}: {}", path.display(), e);
        process::exit(1);
    });

    serde_json::from_str(&content).unwrap_or_else(|e| {
        eprintln!("Error parsing JSON in {}: {}", path.display(), e);
        process::exit(1);
    })
}

fn save_todos(path: &PathBuf, data: &TodoFile) {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap_or_else(|e| {
            eprintln!("Error creating directory {}: {}", parent.display(), e);
            process::exit(1);
        });
    }

    let json = serde_json::to_string_pretty(data).unwrap_or_else(|e| {
        eprintln!("Error serializing JSON: {}", e);
        process::exit(1);
    });

    // 1. Write to a temporary file in the same directory
    let temp_path = path.with_extension("tmp");
    fs::write(&temp_path, json + "\n").unwrap_or_else(|e| {
        eprintln!("Error writing temporary file {}: {}", temp_path.display(), e);
        process::exit(1);
    });

    // 2. Atomically rename/replace the target file
    fs::rename(&temp_path, path).unwrap_or_else(|e| {
        eprintln!("Error replacing {}: {}", path.display(), e);
        // Clean up temp file on failure if needed
        let _ = fs::remove_file(&temp_path);
        process::exit(1);
    });
}

fn next_todo_id(items: &[TodoItem]) -> String {
    let max_num = items
        .iter()
        .filter_map(|item| item.id.strip_prefix("todo-")?.parse::<usize>().ok())
        .max()
        .unwrap_or(0);
    format!("todo-{}", max_num + 1)
}

fn normalize_id(input: &str) -> String {
    if input.starts_with("todo-") {
        input.to_string()
    } else {
        format!("todo-{}", input)
    }
}

fn list_todos(items: &[TodoItem], show_all: bool) {
    let filtered: Vec<&TodoItem> = items
        .iter()
        .filter(|item| {
            if show_all {
                true
            } else {
                item.status != "Completed" && item.status != "Deleted"
            }
        })
        .collect();

    if filtered.is_empty() {
        println!("No matching tasks found.");
        return;
    }

    for item in filtered {
        if item.info.is_empty() {
            println!("{:<8} [{:<9}] {}", item.id, item.status, item.todo);
        } else {
            println!(
                "{:<8} [{:<9}] {} — {}",
                item.id, item.status, item.todo, item.info
            );
        }
    }
}

fn print_usage() {
    println!("Usage:");
    println!("  todo add <task> [info]   Add a new task");
    println!("  todo list [all]          List active tasks (or all with 'all')");
    println!("  todo done <id|number>    Mark a task as Completed");
    println!("  todo remove <id|number>  Mark a task as Deleted");
}
