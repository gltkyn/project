//! Shared core of the life manager.
//!
//! - `librarian` is the client that talks to the `yzd` daemon over a Unix socket.
//! - `todo`, `block`, `diary`, `suggestion` are the data streams. Every write
//!   goes through the librarian and is written to the event log.
//! - `events` lets the AI read the log of everything that happened.
//! - `notification` asks the user about a suggestion with a desktop notification.

use serde::{Deserialize, Serialize};

pub mod protocol {
    use super::{Deserialize, Serialize};

    #[derive(Serialize, Deserialize, Debug)]
    pub enum Request {
        Get(String),
        Records(String),
        /// Records of a shelf, skipping the first N. Used to read only new events.
        RecordsFrom(String, usize),
        Put(String, serde_json::Value),
        AddRecord(String, serde_json::Value),
        ReplaceRecords(String, Vec<serde_json::Value>),
        AppendNote(String, String, String),
        ReadNote(String, String),
        ListNotes(String),
        Log(String, serde_json::Value),
    }

    /// What actually goes over the socket: who is asking, and what.
    #[derive(Serialize, Deserialize, Debug)]
    pub struct Envelope {
        pub module: String,
        pub request: Request,
    }

    #[derive(Serialize, Deserialize, Debug)]
    pub enum Response {
        Ok(serde_json::Value),
        Err(String),
    }
}

pub mod librarian {
    use super::protocol::{Envelope, Request, Response};
    use serde::{Serialize, de::DeserializeOwned};
    use serde_json::Value;
    use std::cell::Cell;
    use std::io::{self, BufRead, BufReader, Write};
    use std::os::unix::net::UnixStream;
    use std::path::PathBuf;

    /// ~/YZ/data — shared by the daemon and every client.
    pub fn data_dir() -> io::Result<PathBuf> {
        let home = std::env::var_os("HOME")
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "HOME is not set"))?;
        let root = PathBuf::from(home).join("YZ/data");
        std::fs::create_dir_all(&root)?;
        Ok(root)
    }

    pub fn socket_path() -> io::Result<PathBuf> {
        Ok(data_dir()?.join("librarian.sock"))
    }

    thread_local! {
        /// True while this thread holds the write lock (so nested calls don't deadlock).
        static LOCKED: Cell<bool> = const { Cell::new(false) };
    }

    #[derive(Clone)]
    pub struct Librarian {
        socket_path: PathBuf,
        lock_path: PathBuf,
        module: String,
    }

    impl Librarian {
        /// Connects to the librarian daemon (running inside yzd).
        /// `module` is the name stamped on every event this client logs.
        /// If the daemon is not running, it spawns yzd automatically.
        pub fn open(module: &str) -> io::Result<Self> {
            let socket_path = socket_path()?;
            let lock_path = data_dir()?.join("write.lock");

            if UnixStream::connect(&socket_path).is_err() {
                // Not running (or a stale socket from a crash): start yzd from next to this binary.
                let exe = std::env::current_exe()?;
                let yzd_bin = exe.with_file_name("yzd");
                if yzd_bin.exists() {
                    std::process::Command::new(yzd_bin)
                        .stdin(std::process::Stdio::null())
                        .stdout(std::process::Stdio::null())
                        .stderr(std::process::Stdio::null())
                        .spawn()?;
                }
                // Wait for the daemon to answer (up to 5 seconds)
                for _ in 0..50 {
                    if UnixStream::connect(&socket_path).is_ok() {
                        break;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(100));
                }
            }

            Ok(Self { socket_path, lock_path, module: module.to_string() })
        }

        /// Run `f` while holding the data write lock, so read-modify-write
        /// steps from different programs can't overwrite each other.
        /// Re-entrant within a thread.
        pub fn locked<R>(&self, f: impl FnOnce() -> io::Result<R>) -> io::Result<R> {
            if LOCKED.get() {
                return f();
            }
            let file = std::fs::OpenOptions::new()
                .create(true)
                .truncate(false)
                .write(true)
                .open(&self.lock_path)?;
            file.lock()?;
            LOCKED.set(true);
            let result = f();
            LOCKED.set(false);
            file.unlock()?;
            result
        }

        fn request(&self, request: Request) -> io::Result<Value> {
            let mut stream = UnixStream::connect(&self.socket_path)?;
            let envelope = Envelope { module: self.module.clone(), request };
            let mut payload = serde_json::to_string(&envelope)?;
            payload.push('\n');
            stream.write_all(payload.as_bytes())?;

            let mut reader = BufReader::new(stream);
            let mut line = String::new();
            reader.read_line(&mut line)?;

            match serde_json::from_str::<Response>(&line)? {
                Response::Ok(v) => Ok(v),
                Response::Err(e) => Err(io::Error::other(e)),
            }
        }

        pub fn get<T: DeserializeOwned + Default>(&self, shelf: &str) -> io::Result<T> {
            let v = self.request(Request::Get(shelf.to_string()))?;
            if v.is_null() { Ok(T::default()) } else { Ok(serde_json::from_value(v)?) }
        }

        pub fn records<T: DeserializeOwned>(&self, shelf: &str) -> io::Result<Vec<T>> {
            Ok(serde_json::from_value(self.request(Request::Records(shelf.to_string()))?)?)
        }

        /// Records after the first `skip` ones.
        pub fn records_from<T: DeserializeOwned>(&self, shelf: &str, skip: usize) -> io::Result<Vec<T>> {
            Ok(serde_json::from_value(self.request(Request::RecordsFrom(shelf.to_string(), skip))?)?)
        }

        pub fn put<T: Serialize>(&self, shelf: &str, value: &T) -> io::Result<()> {
            self.request(Request::Put(shelf.to_string(), serde_json::to_value(value)?))?;
            Ok(())
        }

        pub fn add_record<T: Serialize>(&self, shelf: &str, record: &T) -> io::Result<()> {
            self.request(Request::AddRecord(shelf.to_string(), serde_json::to_value(record)?))?;
            Ok(())
        }

        pub fn replace_records<T: Serialize>(&self, shelf: &str, records: &[T]) -> io::Result<()> {
            let v = records.iter().map(serde_json::to_value).collect::<Result<Vec<_>, _>>()?;
            self.request(Request::ReplaceRecords(shelf.to_string(), v))?;
            Ok(())
        }

        pub fn read_note(&self, folder: &str, name: &str) -> io::Result<String> {
            let v = self.request(Request::ReadNote(folder.to_string(), name.to_string()))?;
            Ok(serde_json::from_value(v)?)
        }

        pub fn list_notes(&self, folder: &str) -> io::Result<Vec<String>> {
            Ok(serde_json::from_value(self.request(Request::ListNotes(folder.to_string()))?)?)
        }

        pub fn append_note(&self, folder: &str, name: &str, text: &str) -> io::Result<()> {
            self.request(Request::AppendNote(folder.to_string(), name.to_string(), text.to_string()))?;
            Ok(())
        }

        /// Write one event to the log. The daemon stamps it with this client's module name.
        pub fn log(&self, action: &str, data: Value) -> io::Result<()> {
            self.request(Request::Log(action.to_string(), data))?;
            Ok(())
        }
    }

    pub(crate) fn not_found(what: String) -> io::Error {
        io::Error::new(io::ErrorKind::NotFound, what)
    }
}

/// The todo stream. Shelf: "todos" (one document).
pub mod todo {
    use crate::librarian::{Librarian, not_found};
    use serde::{Deserialize, Serialize};
    use serde_json::json;
    use std::io;

    pub const TODO: &str = "Todo";
    pub const COMPLETED: &str = "Completed";
    pub const DELETED: &str = "Deleted";

    #[derive(Serialize, Deserialize, Debug, Clone, Default)]
    pub struct TodoFile {
        pub version: u32,
        pub items: Vec<Todo>,
    }

    #[derive(Serialize, Deserialize, Debug, Clone)]
    pub struct Todo {
        pub id: String,
        pub status: String,
        pub todo: String,
        #[serde(default)]
        pub info: String,
    }

    impl Todo {
        pub fn is_open(&self) -> bool {
            self.status != COMPLETED && self.status != DELETED
        }
    }

    pub fn all(lib: &Librarian) -> io::Result<Vec<Todo>> {
        Ok(lib.get::<TodoFile>("todos")?.items)
    }

    pub fn get(lib: &Librarian, id: &str) -> io::Result<Todo> {
        all(lib)?
            .into_iter()
            .find(|t| t.id == id)
            .ok_or_else(|| not_found(format!("no todo with id {id}")))
    }

    pub fn add(lib: &Librarian, text: &str, info: &str) -> io::Result<Todo> {
        lib.locked(|| {
            let mut file: TodoFile = lib.get("todos")?;
            file.version = file.version.max(1);
            let n = file
                .items
                .iter()
                .filter_map(|t| t.id.strip_prefix("todo-")?.parse::<usize>().ok())
                .max()
                .unwrap_or(0);
            let todo = Todo {
                id: format!("todo-{}", n + 1),
                status: TODO.to_string(),
                todo: text.to_string(),
                info: info.to_string(),
            };
            file.items.push(todo.clone());
            lib.put("todos", &file)?;
            lib.log("todo.add", json!(todo))?;
            Ok(todo)
        })
    }

    /// Change a todo's status. Completing a todo also marks its blocks done.
    pub fn set_status(lib: &Librarian, id: &str, status: &str) -> io::Result<Todo> {
        lib.locked(|| {
            let mut file: TodoFile = lib.get("todos")?;
            let todo = file
                .items
                .iter_mut()
                .find(|t| t.id == id)
                .ok_or_else(|| not_found(format!("no todo with id {id}")))?;
            let before = std::mem::replace(&mut todo.status, status.to_string());
            let todo = todo.clone();
            lib.put("todos", &file)?;
            lib.log("todo.status", json!({ "id": id, "from": before, "to": status }))?;
            if status == COMPLETED {
                crate::block::mark_todo_done(lib, id)?;
            }
            Ok(todo)
        })
    }

    /// "3" → "todo-3"
    pub fn normalize_id(input: &str) -> String {
        if input.starts_with("todo-") { input.to_string() } else { format!("todo-{input}") }
    }
}

/// The block stream: todos boxed in time. Shelf: "blocks" (one block per line).
pub mod block {
    use crate::librarian::{Librarian, not_found};
    use crate::todo;
    use chrono::NaiveDate;
    use serde::{Deserialize, Serialize};
    use serde_json::json;
    use std::io;

    #[derive(Serialize, Deserialize, Debug, Clone)]
    pub struct Block {
        pub id: u64,
        /// YYYY-MM-DD
        pub date: String,
        /// hours from midnight of `date`; end may pass 24 for blocks crossing midnight
        pub start_hour: f64,
        pub end_hour: f64,
        pub title: String,
        #[serde(default)]
        pub done: bool,
        #[serde(default)]
        pub todo_id: Option<String>,
    }

    impl Block {
        pub fn day(&self) -> Option<NaiveDate> {
            NaiveDate::parse_from_str(&self.date, "%Y-%m-%d").ok()
        }

        pub fn overlaps(&self, date: &str, start: f64, end: f64) -> bool {
            self.date == date && start < self.end_hour && self.start_hour < end
        }
    }

    pub fn all(lib: &Librarian) -> io::Result<Vec<Block>> {
        lib.records("blocks")
    }

    pub fn on_day(lib: &Librarian, day: NaiveDate) -> io::Result<Vec<Block>> {
        let d = day.format("%Y-%m-%d").to_string();
        let mut v: Vec<Block> = all(lib)?.into_iter().filter(|b| b.date == d).collect();
        v.sort_by(|a, b| a.start_hour.total_cmp(&b.start_hour));
        Ok(v)
    }

    /// Todo in, block out.
    pub fn from_todo(lib: &Librarian, todo_id: &str, day: NaiveDate, start: f64, end: f64) -> io::Result<Block> {
        lib.locked(|| {
            let t = todo::get(lib, todo_id)?;
            if t.status == todo::DELETED {
                return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("{todo_id} is deleted")));
            }
            if !(end > start) {
                return Err(io::Error::new(io::ErrorKind::InvalidInput, "end must be after start"));
            }
            let blocks = all(lib)?;
            let block = Block {
                id: blocks.iter().map(|b| b.id).max().unwrap_or(0) + 1,
                date: day.format("%Y-%m-%d").to_string(),
                start_hour: start,
                end_hour: end,
                title: t.todo,
                done: t.status == todo::COMPLETED,
                todo_id: Some(t.id),
            };
            lib.add_record("blocks", &block)?;
            lib.log("block.add", json!(block))?;
            Ok(block)
        })
    }

    pub fn remove(lib: &Librarian, id: u64) -> io::Result<Block> {
        lib.locked(|| {
            let mut blocks = all(lib)?;
            let pos = blocks
                .iter()
                .position(|b| b.id == id)
                .ok_or_else(|| not_found(format!("no block with id {id}")))?;
            let removed = blocks.remove(pos);
            lib.replace_records("blocks", &blocks)?;
            lib.log("block.remove", json!(removed))?;
            Ok(removed)
        })
    }

    pub(crate) fn mark_todo_done(lib: &Librarian, todo_id: &str) -> io::Result<()> {
        lib.locked(|| {
            let mut blocks = all(lib)?;
            let mut changed = Vec::new();
            for b in blocks.iter_mut().filter(|b| b.todo_id.as_deref() == Some(todo_id) && !b.done) {
                b.done = true;
                changed.push(b.id);
            }
            if !changed.is_empty() {
                lib.replace_records("blocks", &blocks)?;
                lib.log("block.done", json!({ "todo_id": todo_id, "blocks": changed }))?;
            }
            Ok(())
        })
    }
}

/// The diary stream. Folder: "browser/<date>/<HH-MM>.diary"
pub mod diary {
    use crate::librarian::Librarian;
    use chrono::Local;
    use serde_json::json;
    use std::io;

    pub fn add_entry(lib: &Librarian, text: &str) -> io::Result<()> {
        let text = text.trim();
        if text.is_empty() {
            return Ok(());
        }
        let now = Local::now();
        let folder = format!("browser/{}", now.format("%Y-%m-%d"));
        let name = format!("{}.diary", now.format("%H-%M"));
        lib.append_note(&folder, &name, text)?;
        lib.log("diary.entry", json!({ "text": text }))
    }
}

/// The daily list: things that come back on a schedule. Shelf: "daily" (one document).
/// Each morning the AI suggests adding the ones that are due to the todo list.
pub mod daily {
    use crate::librarian::{Librarian, not_found};
    use chrono::{Datelike, NaiveDate, Weekday};
    use serde::{Deserialize, Serialize};
    use serde_json::json;
    use std::io;

    #[derive(Serialize, Deserialize, Debug, Clone, Default)]
    pub struct DailyFile {
        pub version: u32,
        pub items: Vec<Item>,
    }

    #[derive(Serialize, Deserialize, Debug, Clone)]
    pub struct Item {
        pub id: u64,
        pub text: String,
        /// "daily", "weekdays", "weekends", days like "mon,thu", or "every 3"
        pub repeat: String,
        /// YYYY-MM-DD of the last day it was suggested
        #[serde(default)]
        pub last: Option<String>,
    }

    pub enum Repeat {
        Days(Vec<Weekday>),
        /// Every N days after the last time
        Every(i64),
    }

    pub fn parse(spec: &str) -> Result<Repeat, String> {
        use Weekday::*;
        let spec = spec.trim().to_lowercase();
        Ok(match spec.as_str() {
            "daily" => Repeat::Days(vec![Mon, Tue, Wed, Thu, Fri, Sat, Sun]),
            "weekdays" => Repeat::Days(vec![Mon, Tue, Wed, Thu, Fri]),
            "weekends" => Repeat::Days(vec![Sat, Sun]),
            _ => {
                if let Some(n) = spec.strip_prefix("every ") {
                    return match n.trim().parse::<i64>() {
                        Ok(n) if n >= 1 => Ok(Repeat::Every(n)),
                        _ => Err(format!("\"{spec}\": after \"every\" give a number of days, like \"every 3\"")),
                    };
                }
                let days = spec
                    .split([',', ' '])
                    .filter(|d| !d.is_empty())
                    .map(|d| d.parse::<Weekday>().map_err(|_| format!("unknown repeat \"{d}\" (try daily, weekdays, mon,thu or every 3)")))
                    .collect::<Result<Vec<_>, _>>()?;
                if days.is_empty() {
                    return Err("empty repeat".to_string());
                }
                Repeat::Days(days)
            }
        })
    }

    /// Due on `day`, and not already suggested that day.
    pub fn is_due(item: &Item, day: NaiveDate) -> bool {
        let today = day.format("%Y-%m-%d").to_string();
        if item.last.as_deref() == Some(today.as_str()) {
            return false;
        }
        match parse(&item.repeat) {
            Ok(Repeat::Days(days)) => days.contains(&day.weekday()),
            Ok(Repeat::Every(n)) => match item.last.as_deref().and_then(|l| NaiveDate::parse_from_str(l, "%Y-%m-%d").ok()) {
                Some(last) => (day - last).num_days() >= n,
                None => true,
            },
            Err(_) => false,
        }
    }

    pub fn all(lib: &Librarian) -> io::Result<Vec<Item>> {
        Ok(lib.get::<DailyFile>("daily")?.items)
    }

    pub fn add(lib: &Librarian, text: &str, repeat: &str) -> io::Result<Item> {
        parse(repeat).map_err(|e| io::Error::new(io::ErrorKind::InvalidInput, e))?;
        lib.locked(|| {
            let mut file: DailyFile = lib.get("daily")?;
            file.version = file.version.max(1);
            let item = Item {
                id: file.items.iter().map(|i| i.id).max().unwrap_or(0) + 1,
                text: text.trim().to_string(),
                repeat: repeat.trim().to_lowercase(),
                last: None,
            };
            file.items.push(item.clone());
            lib.put("daily", &file)?;
            lib.log("daily.add", json!(item))?;
            Ok(item)
        })
    }

    pub fn remove(lib: &Librarian, id: u64) -> io::Result<Item> {
        lib.locked(|| {
            let mut file: DailyFile = lib.get("daily")?;
            let pos = file.items.iter().position(|i| i.id == id).ok_or_else(|| not_found(format!("no daily item with id {id}")))?;
            let removed = file.items.remove(pos);
            lib.put("daily", &file)?;
            lib.log("daily.remove", json!(removed))?;
            Ok(removed)
        })
    }

    /// Remember that the item was suggested on `day`.
    pub fn mark(lib: &Librarian, id: u64, day: &str) -> io::Result<()> {
        lib.locked(|| {
            let mut file: DailyFile = lib.get("daily")?;
            if let Some(item) = file.items.iter_mut().find(|i| i.id == id) {
                item.last = Some(day.to_string());
                lib.put("daily", &file)?;
            }
            Ok(())
        })
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        fn item(repeat: &str, last: Option<&str>) -> Item {
            Item { id: 1, text: "x".into(), repeat: repeat.into(), last: last.map(String::from) }
        }

        fn day(s: &str) -> NaiveDate {
            NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
        }

        #[test]
        fn daily_is_due_every_day_until_suggested() {
            assert!(is_due(&item("daily", None), day("2026-12-13")));
            assert!(!is_due(&item("daily", Some("2026-12-13")), day("2026-12-13")));
            assert!(is_due(&item("daily", Some("2026-12-12")), day("2026-12-13")));
        }

        #[test]
        fn weekdays_skip_the_weekend() {
            // 2026-12-12 is a Saturday, 2026-12-14 a Monday
            assert!(!is_due(&item("weekdays", None), day("2026-12-12")));
            assert!(is_due(&item("weekdays", None), day("2026-12-14")));
            assert!(is_due(&item("weekends", None), day("2026-12-12")));
        }

        #[test]
        fn named_days() {
            assert!(is_due(&item("mon,thu", None), day("2026-12-14")));
            assert!(is_due(&item("Mon Thu", None), day("2026-12-17")));
            assert!(!is_due(&item("mon,thu", None), day("2026-12-15")));
        }

        #[test]
        fn every_n_days_counts_from_the_last_time() {
            assert!(is_due(&item("every 3", None), day("2026-12-12")));
            assert!(!is_due(&item("every 3", Some("2026-12-11")), day("2026-12-13")));
            assert!(is_due(&item("every 3", Some("2026-12-10")), day("2026-12-13")));
        }

        #[test]
        fn bad_repeats_are_refused() {
            for bad in ["", "sometimes", "every x", "every 0", "mon,funday"] {
                assert!(parse(bad).is_err(), "{bad}");
            }
        }
    }
}

/// Rails on the timeline, side by side. Shelf: "tracks" (one entry per line).
/// An entry lasts until the next one on its rail, so a rail holds one thing at a time.
pub mod track {
    use crate::librarian::Librarian;
    use serde::{Deserialize, Serialize};
    use serde_json::json;
    use std::io;

    #[derive(Serialize, Deserialize, Debug, Clone)]
    pub struct Entry {
        pub track: String,
        pub name: String,
        /// RFC 3339
        pub start: String,
    }

    pub fn add(lib: &Librarian, entry: &Entry) -> io::Result<()> {
        lib.add_record("tracks", entry)?;
        lib.log("track.add", json!(entry))
    }
}

/// What the AI writes back. Shelf: "suggestions" (one per line).
/// The AI only suggests; a suggestion is applied only when the user accepts it.
pub mod suggestion {
    use crate::block;
    use crate::todo;
    use crate::track;
    use crate::librarian::{Librarian, not_found};
    use chrono::{Local, NaiveDate};
    use serde::{Deserialize, Serialize};
    use serde_json::json;
    use std::io;

    pub const PENDING: &str = "pending";
    pub const ACCEPTED: &str = "accepted";
    pub const REJECTED: &str = "rejected";

    /// What happens if the user says yes.
    #[derive(Serialize, Deserialize, Debug, Clone)]
    #[serde(tag = "kind", rename_all = "snake_case")]
    pub enum Action {
        /// Box a todo into time (becomes a block).
        PlaceTodo { todo_id: String, date: String, start_hour: f64, end_hour: f64 },
        /// Create a new todo. Used by diary interpretation.
        CreateTodo { text: String, info: String },
        /// Mark an open todo done. Used by diary interpretation.
        MarkDone { todo_id: String },
        /// Start something on a timeline rail (location, activity).
        Track { track: String, name: String, start: String },
        /// Just a message, nothing to apply.
        Message,
    }

    #[derive(Serialize, Deserialize, Debug, Clone)]
    pub struct Suggestion {
        pub id: u64,
        pub time: String,
        pub status: String,
        pub message: String,
        pub action: Action,
    }

    pub fn add(lib: &Librarian, message: &str, action: Action) -> io::Result<Suggestion> {
        lib.locked(|| {
            let all = all(lib)?;
            let s = Suggestion {
                id: all.iter().map(|s| s.id).max().unwrap_or(0) + 1,
                time: Local::now().to_rfc3339(),
                status: PENDING.to_string(),
                message: message.to_string(),
                action,
            };
            lib.add_record("suggestions", &s)?;
            lib.log("ai.suggest", json!(s))?;
            Ok(s)
        })
    }

    pub fn all(lib: &Librarian) -> io::Result<Vec<Suggestion>> {
        lib.records("suggestions")
    }

    pub fn pending(lib: &Librarian) -> io::Result<Vec<Suggestion>> {
        Ok(all(lib)?.into_iter().filter(|s| s.status == PENDING).collect())
    }

    /// The user said yes: apply the action, then mark it accepted.
    pub fn accept(lib: &Librarian, id: u64) -> io::Result<Suggestion> {
        lib.locked(|| {
            let s = get_pending(lib, id)?;
            match &s.action {
                Action::PlaceTodo { todo_id, date, start_hour, end_hour } => {
                    let day = NaiveDate::parse_from_str(date, "%Y-%m-%d")
                        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
                    block::from_todo(lib, todo_id, day, *start_hour, *end_hour)?;
                }
                Action::CreateTodo { text, info } => {
                    todo::add(lib, text, info)?;
                }
                Action::MarkDone { todo_id } => {
                    if !todo::get(lib, todo_id)?.is_open() {
                        return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("{todo_id} is already done or deleted")));
                    }
                    todo::set_status(lib, todo_id, todo::COMPLETED)?;
                }
                Action::Track { track: rail, name, start } => {
                    track::add(lib, &track::Entry { track: rail.clone(), name: name.clone(), start: start.clone() })?;
                }
                Action::Message => {}
            }
            set_status(lib, id, ACCEPTED, "suggestion.accept")
        })
    }

    /// The user said no. Logged, so the AI can learn from it.
    pub fn reject(lib: &Librarian, id: u64) -> io::Result<Suggestion> {
        lib.locked(|| {
            get_pending(lib, id)?;
            set_status(lib, id, REJECTED, "suggestion.reject")
        })
    }

    fn get_pending(lib: &Librarian, id: u64) -> io::Result<Suggestion> {
        let s = all(lib)?
            .into_iter()
            .find(|s| s.id == id)
            .ok_or_else(|| not_found(format!("no suggestion with id {id}")))?;
        if s.status != PENDING {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("suggestion {id} is already {}", s.status)));
        }
        Ok(s)
    }

    fn set_status(lib: &Librarian, id: u64, status: &str, action: &str) -> io::Result<Suggestion> {
        let mut all = all(lib)?;
        let s = all.iter_mut().find(|s| s.id == id).ok_or_else(|| not_found(format!("no suggestion with id {id}")))?;
        s.status = status.to_string();
        let s = s.clone();
        lib.replace_records("suggestions", &all)?;
        lib.log(action, json!({ "id": id, "message": s.message }))?;
        Ok(s)
    }
}

/// The log of everything that happened. Shelf: "events".
pub mod events {
    use crate::librarian::Librarian;
    use serde::Deserialize;
    use serde_json::Value;
    use std::io;

    #[derive(Deserialize, Debug, Clone)]
    pub struct Event {
        pub time: String,
        pub module: String,
        pub action: String,
        pub data: Value,
    }

    /// Events after the first `seen` ones. Keep the count to read only what's new.
    pub fn since(lib: &Librarian, seen: usize) -> io::Result<Vec<Event>> {
        lib.records_from("events", seen)
    }
}

/// The personal dictionary the AI uses to interpret diary entries.
/// Shelf: "dictionary" (one document). The AI reads it; it never writes it.
pub mod dictionary {
    use crate::librarian::{Librarian, not_found};
    use serde::{Deserialize, Serialize};
    use serde_json::json;
    use std::io;

    pub const SHELF: &str = "dictionary";

    #[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
    #[serde(rename_all = "snake_case")]
    pub enum Kind {
        /// Whole-fragment match: "gym" → "go to the gym".
        Expand,
        /// Skip fragments matching this trigger.
        Ignore,
        /// Force-extract this exact title, even if short.
        Pin,
    }

    #[derive(Serialize, Deserialize, Debug, Clone)]
    pub struct Entry {
        pub id: u64,
        pub kind: Kind,
        /// Case-insensitive whole-fragment trigger.
        pub trigger: String,
        /// Used only for `Expand`.
        #[serde(default)]
        pub expansion: String,
        /// Accept the resulting suggestion without asking.
        #[serde(default)]
        pub auto_accept: bool,
    }

    #[derive(Serialize, Deserialize, Debug, Clone, Default)]
    pub struct Dictionary {
        pub version: u32,
        pub entries: Vec<Entry>,
    }

    impl Dictionary {
        pub fn all(lib: &Librarian) -> io::Result<Vec<Entry>> {
            Ok(lib.get::<Dictionary>(SHELF)?.entries)
        }

        pub fn add(lib: &Librarian, mut entry: Entry) -> io::Result<Entry> {
            lib.locked(|| {
                let mut file: Dictionary = lib.get(SHELF)?;
                if file.entries.iter().any(|e| {
                    e.kind == entry.kind && e.trigger.to_lowercase() == entry.trigger.to_lowercase()
                }) {
                    return Err(io::Error::new(
                        io::ErrorKind::AlreadyExists,
                        format!("{:?} entry already exists for {:?}", entry.kind, entry.trigger),
                    ));
                }
                file.version = file.version.max(1);
                entry.id = file.entries.iter().map(|e| e.id).max().unwrap_or(0) + 1;
                file.entries.push(entry.clone());
                lib.put(SHELF, &file)?;
                lib.log("dict.add", json!(entry))?;
                Ok(entry)
            })
        }

        pub fn remove(lib: &Librarian, id: u64) -> io::Result<Entry> {
            lib.locked(|| {
                let mut file: Dictionary = lib.get(SHELF)?;
                let pos = file.entries.iter().position(|e| e.id == id)
                    .ok_or_else(|| not_found(format!("no dictionary entry with id {id}")))?;
                let removed = file.entries.remove(pos);
                lib.put(SHELF, &file)?;
                lib.log("dict.remove", json!(removed))?;
                Ok(removed)
            })
        }

        pub fn update(lib: &Librarian, entry: Entry) -> io::Result<Entry> {
            lib.locked(|| {
                let mut file: Dictionary = lib.get(SHELF)?;
                let slot = file.entries.iter_mut().find(|e| e.id == entry.id)
                    .ok_or_else(|| not_found(format!("no dictionary entry with id {}", entry.id)))?;
                *slot = entry.clone();
                lib.put(SHELF, &file)?;
                lib.log("dict.update", json!(entry))?;
                Ok(entry)
            })
        }

        /// Apply the dictionary to one diary fragment.
        ///
        /// Returns `Some((resolved_text, auto_accept))` or `None` if the
        /// fragment should be dropped. Order: Pin → Ignore → Expand → raw.
        pub fn resolve(entries: &[Entry], fragment: &str) -> Option<(String, bool)> {
            let frag = fragment.trim();
            if frag.is_empty() {
                return None;
            }
            let lower = frag.to_lowercase();

            if let Some(e) = entries.iter().find(|e| {
                e.kind == Kind::Pin && e.trigger.to_lowercase() == lower
            }) {
                return Some((e.trigger.clone(), e.auto_accept));
            }
            if entries.iter().any(|e| {
                e.kind == Kind::Ignore && e.trigger.to_lowercase() == lower
            }) {
                return None;
            }
            if let Some(e) = entries.iter().find(|e| {
                e.kind == Kind::Expand && e.trigger.to_lowercase() == lower
            }) {
                return Some((e.expansion.clone(), e.auto_accept));
            }
            if frag.chars().count() < 3 {
                return None;
            }
            Some((frag.to_string(), false))
        }
    }
}

/// Desktop notification with Accept / Reject buttons for one suggestion.
/// Uses `notify-send` (libnotify ≥ 0.8) so there's no extra crate.
pub mod notification {
    use crate::librarian::Librarian;
    use crate::suggestion::{self, Suggestion};
    use std::process::Command;

    /// Blocks until the user clicks a button or the notification closes.
    /// Closing it without choosing leaves the suggestion pending (`notify list`).
    pub fn ask(lib: &Librarian, s: &Suggestion) {
        let out = Command::new("notify-send")
            .args(["--app-name=yzd", "--wait"])
            .args(["--action=accept=Accept", "--action=reject=Reject"])
            .arg("Suggestion")
            .arg(&s.message)
            .output();
        let answer = match out {
            Ok(o) => String::from_utf8_lossy(&o.stdout).trim().to_string(),
            Err(e) => return eprintln!("[notification] notify-send failed: {e}"),
        };
        let result = match answer.as_str() {
            "accept" => suggestion::accept(lib, s.id).map(drop),
            "reject" => suggestion::reject(lib, s.id).map(drop),
            _ => Ok(()),
        };
        if let Err(e) = result {
            eprintln!("[notification] suggestion {}: {e}", s.id);
        }
    }
}
