//! The librarian: the one module that owns the data folder.
//!
//! Modules never touch files themselves. They hand their data to the
//! librarian and ask it for data back. Everything lives under ~/YZ/data.
//!
//! Three kinds of shelf:
//! - documents: one whole JSON value per shelf      (get / put)          e.g. todos.json
//! - records:   one JSON value per line, appendable (records / add_record / replace_records) e.g. blocks.json
//! - notes:     free text files inside a folder     (write_note / read_note / list_notes)   e.g. diary entries

pub mod librarian {
    use serde::{Serialize, de::DeserializeOwned};
    use std::fs;
    use std::io::{self, Write};
    use std::path::{Component, Path, PathBuf};

    pub struct Librarian {
        root: PathBuf,
    }

    impl Librarian {
        /// Open the library at ~/YZ/data (created if missing).
        pub fn open() -> io::Result<Self> {
            let home = std::env::var_os("HOME")
                .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "HOME is not set"))?;
            Self::at(PathBuf::from(home).join("YZ/data"))
        }

        /// Open a library somewhere else (useful for tests).
        pub fn at(root: PathBuf) -> io::Result<Self> {
            fs::create_dir_all(&root)?;
            Ok(Self { root })
        }

        // ---------- documents ----------

        /// Read a whole document. Missing shelf → T::default().
        pub fn get<T: DeserializeOwned + Default>(&self, shelf: &str) -> io::Result<T> {
            match fs::read_to_string(self.file(shelf)?) {
                Ok(text) => serde_json::from_str(&text).map_err(|e| bad(shelf, e)),
                Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(T::default()),
                Err(e) => Err(e),
            }
        }

        /// Replace a whole document.
        pub fn put<T: Serialize>(&self, shelf: &str, value: &T) -> io::Result<()> {
            let text = serde_json::to_string_pretty(value).map_err(|e| bad(shelf, e))?;
            write_atomic(&self.file(shelf)?, text.as_bytes())
        }

        // ---------- records ----------

        /// Read every record on a shelf. Missing shelf → empty list.
        pub fn records<T: DeserializeOwned>(&self, shelf: &str) -> io::Result<Vec<T>> {
            let text = match fs::read_to_string(self.file(shelf)?) {
                Ok(text) => text,
                Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
                Err(e) => return Err(e),
            };
            text.lines()
                .enumerate()
                .filter(|(_, l)| !l.trim().is_empty())
                .map(|(i, l)| {
                    serde_json::from_str(l).map_err(|e| bad(&format!("{shelf} line {}", i + 1), e))
                })
                .collect()
        }

        /// Add one record to the end of a shelf.
        pub fn add_record<T: Serialize>(&self, shelf: &str, record: &T) -> io::Result<()> {
            let line = serde_json::to_string(record).map_err(|e| bad(shelf, e))?;
            let mut file = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(self.file(shelf)?)?;
            writeln!(file, "{line}")
        }

        /// Rewrite a shelf with exactly these records (for edits and removals).
        pub fn replace_records<T: Serialize>(&self, shelf: &str, records: &[T]) -> io::Result<()> {
            let mut text = String::new();
            for r in records {
                text.push_str(&serde_json::to_string(r).map_err(|e| bad(shelf, e))?);
                text.push('\n');
            }
            write_atomic(&self.file(shelf)?, text.as_bytes())
        }

        // ---------- notes ----------

        /// Write a text note into a folder shelf, e.g. ("diary/2026-11-27", "11-07.diary").
        pub fn write_note(&self, folder: &str, name: &str, text: &str) -> io::Result<()> {
            let dir = self.path(folder)?;
            fs::create_dir_all(&dir)?;
            write_atomic(&dir.join(checked_name(name)?), text.as_bytes())
        }

        pub fn read_note(&self, folder: &str, name: &str) -> io::Result<String> {
            fs::read_to_string(self.path(folder)?.join(checked_name(name)?))
        }

        /// Note names in a folder, sorted. Missing folder → empty list.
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

        // ---------- paths ----------

        fn file(&self, shelf: &str) -> io::Result<PathBuf> {
            let mut p = self.path(shelf)?;
            p.set_extension("json");
            if let Some(parent) = p.parent() {
                fs::create_dir_all(parent)?;
            }
            Ok(p)
        }

        /// Shelf names may contain '/' but can never escape the library.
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

    /// Write to a temp file then rename, so a crash never leaves half a file.
    fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
        let tmp = path.with_extension("tmp");
        fs::write(&tmp, bytes)?;
        fs::rename(tmp, path)
    }

    fn bad(what: &str, e: serde_json::Error) -> io::Error {
        io::Error::new(io::ErrorKind::InvalidData, format!("invalid data in {what}: {e}"))
    }
}
