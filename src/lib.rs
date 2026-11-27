//! Shared core of the life manager.
//!
//! - `librarian` owns ~/YZ/data. Only it touches files.
//! - `todo`, `block`, `diary`, `suggestion` are the data streams. Every write
//!   goes through the librarian and is written to the event log.
//! - `events` lets the AI read the log of everything that happened.
//!
//! Stream:  todo ──todos──▶ librarian ──todos──▶ blocks ──blocks──▶ librarian ──blocks──▶ time view
//!                                   └──────── event log ────────▶ AI (in yzd)

pub mod librarian {
    use chrono::Local;
    use serde::{Serialize, de::DeserializeOwned};
    use serde_json::{Value, json};
    use std::fs;
    use std::io::{self, Write};
    use std::path::{Component, Path, PathBuf};

    #[derive(Clone)]
    pub struct Librarian {
        root: PathBuf,
        module: String,
    }

    impl Librarian {
        /// Open the library at ~/YZ/data. `module` is who is asking ("todo", "yzd", ...);
        /// it is stamped on every event this module causes.
        pub fn open(module: &str) -> io::Result<Self> {
            let home = std::env::var_os("HOME")
                .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "HOME is not set"))?;
            Self::at(PathBuf::from(home).join("YZ/data"), module)
        }

        pub fn at(root: PathBuf, module: &str) -> io::Result<Self> {
            fs::create_dir_all(&root)?;
            Ok(Self { root, module: module.to_string() })
        }

        // ---------- reading (public: anyone may ask) ----------

        /// A whole document. Missing → T::default().
        pub fn get<T: DeserializeOwned + Default>(&self, shelf: &str) -> io::Result<T> {
            match fs::read_to_string(self.file(shelf)?) {
                Ok(text) => serde_json::from_str(&text).map_err(|e| bad(shelf, e)),
                Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(T::default()),
                Err(e) => Err(e),
            }
        }

        /// Every record on a line-per-record shelf. Missing → empty.
        pub fn records<T: DeserializeOwned>(&self, shelf: &str) -> io::Result<Vec<T>> {
            let text = match fs::read_to_string(self.file(shelf)?) {
                Ok(text) => text,
                Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
                Err(e) => return Err(e),
            };
            text.lines()
                .enumerate()
                .filter(|(_, l)| !l.trim().is_empty())
                .map(|(i, l)| serde_json::from_str(l).map_err(|e| bad(&format!("{shelf} line {}", i + 1), e)))
                .collect()
        }

        pub fn read_note(&self, folder: &str, name: &str) -> io::Result<String> {
            fs::read_to_string(self.path(folder)?.join(checked_name(name)?))
        }

        pub fn list_notes(&self, folder: &str) -> io::Result<Vec<String>> {
            let dir = match fs::read_dir(self.path(folder)?) {
                Ok(d) => d,
                Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
                Err(e) => return Err(e),
            };
            let mut names: Vec<String> = dir
                .filter_map(|e| e.ok())
                .filter(|e| e.path().is_file())
                .filter_map(|e| e.file_name().into_string().ok())
                .collect();
            names.sort();
            Ok(names)
        }

        // ---------- writing (crate-only: modules must use the streams) ----------

        pub(crate) fn put<T: Serialize>(&self, shelf: &str, value: &T) -> io::Result<()> {
            let text = serde_json::to_string_pretty(value).map_err(|e| bad(shelf, e))?;
            write_atomic(&self.file(shelf)?, text.as_bytes())
        }

        pub(crate) fn add_record<T: Serialize>(&self, shelf: &str, record: &T) -> io::Result<()> {
            let line = serde_json::to_string(record).map_err(|e| bad(shelf, e))?;
            append_line(&self.file(shelf)?, &line)
        }

        pub(crate) fn replace_records<T: Serialize>(&self, shelf: &str, records: &[T]) -> io::Result<()> {
            let mut text = String::new();
            for r in records {
                text.push_str(&serde_json::to_string(r).map_err(|e| bad(shelf, e))?);
                text.push('\n');
            }
            write_atomic(&self.file(shelf)?, text.as_bytes())
        }

        pub(crate) fn append_note(&self, folder: &str, name: &str, text: &str) -> io::Result<()> {
            let dir = self.path(folder)?;
            fs::create_dir_all(&dir)?;
            append_line(&dir.join(checked_name(name)?), text)
        }

        /// Write one event to the log. Called by every stream write.
        pub(crate) fn log(&self, action: &str, data: Value) -> io::Result<()> {
            let event = json!({
                "time": Local::now().to_rfc3339(),
                "module": self.module,
                "action": action,
                "data": data,
            });
            append_line(&self.file("events")?, &event.to_string())
        }

        // ---------- paths ----------

        fn file(&self, shelf: &str) -> io::Result<PathBuf> {
            let mut p = self.path(shelf)?;
            p.set_extension("json");
            if let Some(parent) = p.parent() {
                fs::create_dir_all(parent)?;
            }
            Ok(p)
        }

        /// Shelf names may contain '/' but can never leave the library.
        fn path(&self, shelf: &str) -> io::Result<PathBuf> {
            let rel = Path::new(shelf);
            if shelf.is_empty() || !rel.components().all(|c| matches!(c, Component::Normal(_))) {
                return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("bad shelf name: {shelf}")));
            }
            Ok(self.root.join(rel))
        }
    }

    fn checked_name(name: &str) -> io::Result<&str> {
        if name.is_empty() || name.contains('/') || name == "." || name == ".." {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("bad note name: {name}")));
        }
        Ok(name)
    }

    fn append_line(path: &Path, line: &str) -> io::Result<()> {
        let mut f = fs::OpenOptions::new().create(true).append(true).open(path)?;
        writeln!(f, "{line}")
    }

    /// Temp file + rename: a crash never leaves half a file.
    fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
        let tmp = path.with_extension("tmp");
        fs::write(&tmp, bytes)?;
        fs::rename(tmp, path)
    }

    pub(crate) fn bad(what: &str, e: serde_json::Error) -> io::Error {
        io::Error::new(io::ErrorKind::InvalidData, format!("invalid data in {what}: {e}"))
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
    }

    /// Change a todo's status. Completing a todo also marks its blocks done.
    pub fn set_status(lib: &Librarian, id: &str, status: &str) -> io::Result<Todo> {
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
    }

    pub fn remove(lib: &Librarian, id: u64) -> io::Result<Block> {
        let mut blocks = all(lib)?;
        let pos = blocks
            .iter()
            .position(|b| b.id == id)
            .ok_or_else(|| not_found(format!("no block with id {id}")))?;
        let removed = blocks.remove(pos);
        lib.replace_records("blocks", &blocks)?;
        lib.log("block.remove", json!(removed))?;
        Ok(removed)
    }

    pub(crate) fn mark_todo_done(lib: &Librarian, todo_id: &str) -> io::Result<()> {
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

/// What the AI writes back. Shelf: "suggestions" (one per line).
/// The AI only suggests; a suggestion is applied only when the user accepts it.
pub mod suggestion {
    use crate::block;
    use crate::todo;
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
    }

    pub fn all(lib: &Librarian) -> io::Result<Vec<Suggestion>> {
        lib.records("suggestions")
    }

    pub fn pending(lib: &Librarian) -> io::Result<Vec<Suggestion>> {
        Ok(all(lib)?.into_iter().filter(|s| s.status == PENDING).collect())
    }

    /// The user said yes: apply the action, then mark it accepted.
    pub fn accept(lib: &Librarian, id: u64) -> io::Result<Suggestion> {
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
            Action::Message => {}
        }
        set_status(lib, id, ACCEPTED, "suggestion.accept")
    }


    /// The user said no. Logged, so the AI can learn from it.
    pub fn reject(lib: &Librarian, id: u64) -> io::Result<Suggestion> {
        get_pending(lib, id)?;
        set_status(lib, id, REJECTED, "suggestion.reject")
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

/// Shows suggestions to the user as desktop notifications (notify-send → dunst)
/// with Accept / Reject buttons.
pub mod notification {
    use crate::librarian::Librarian;
    use crate::suggestion::{self, Suggestion};
    use serde_json::json;
    use std::process::Command;

    /// Show one suggestion and wait for the answer. Blocks: call it from its own thread.
    /// Dismissing the notification leaves the suggestion pending (see `notify list`).
    pub fn ask(lib: &Librarian, s: &Suggestion) {
        let _ = lib.log("notification.shown", json!({ "suggestion": s.id }));
        let output = Command::new("notify-send")
            .args(["--app-name=yz", "-A", "accept=Accept", "-A", "reject=Reject"])
            .arg(format!("Suggestion #{}", s.id))
            .arg(&s.message)
            .output();
        let answer = match output {
            Ok(out) => String::from_utf8_lossy(&out.stdout).trim().to_string(),
            Err(e) => return eprintln!("[notification] notify-send failed: {e}"),
        };
        let result = match answer.as_str() {
            "accept" => suggestion::accept(lib, s.id).map(|_| ()),
            "reject" => suggestion::reject(lib, s.id).map(|_| ()),
            _ => Ok(()),
        };
        if let Err(e) = result {
            eprintln!("[notification] suggestion {}: {e}", s.id);
            let _ = Command::new("notify-send").args(["--app-name=yz", "Could not apply suggestion"]).arg(e.to_string()).status();
        }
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
        Ok(lib.records::<Event>("events")?.into_iter().skip(seen).collect())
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
        }

        pub fn remove(lib: &Librarian, id: u64) -> io::Result<Entry> {
            let mut file: Dictionary = lib.get(SHELF)?;
            let pos = file.entries.iter().position(|e| e.id == id)
                .ok_or_else(|| not_found(format!("no dictionary entry with id {id}")))?;
            let removed = file.entries.remove(pos);
            lib.put(SHELF, &file)?;
            lib.log("dict.remove", json!(removed))?;
            Ok(removed)
        }

        pub fn update(lib: &Librarian, entry: Entry) -> io::Result<Entry> {
            let mut file: Dictionary = lib.get(SHELF)?;
            let slot = file.entries.iter_mut().find(|e| e.id == entry.id)
                .ok_or_else(|| not_found(format!("no dictionary entry with id {}", entry.id)))?;
            *slot = entry.clone();
            lib.put(SHELF, &file)?;
            lib.log("dict.update", json!(entry))?;
            Ok(entry)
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
