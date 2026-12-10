// The Librarian Server: runs inside yzd as a background task.
use project::protocol::{Request, Response};
use serde_json::json;
use std::fs;
use std::io::{self, BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Component, Path, PathBuf};

pub fn run() {
    let home = std::env::var_os("HOME").expect("HOME is not set");
    let root = PathBuf::from(home).join("YZ/data");
    fs::create_dir_all(&root).unwrap();
    let socket_path = root.join("librarian.sock");

    // Remove stale socket if the previous daemon crashed
    if socket_path.exists() {
        if UnixStream::connect(&socket_path).is_err() {
            let _ = fs::remove_file(&socket_path);
        } else {
            println!("[librarian] Already running.");
            return;
        }
    }

    let listener = match UnixListener::bind(&socket_path) {
        Ok(l) => l,
        Err(e) => return eprintln!("[librarian] Failed to bind socket: {}", e),
    };
    
    println!("[librarian] Listening on {:?}", socket_path);

    // First run: write the default rules, so there is something to edit.
    // Done here because only one librarian can hold the socket.
    let rules = root.join("rules/rules.toml");
    if !rules.exists() {
        let written = fs::create_dir_all(root.join("rules"))
            .and_then(|()| fs::write(&rules, crate::rules::DEFAULT));
        if let Err(e) = written {
            eprintln!("[librarian] cannot write rules.toml: {e}");
        }
    }

    for stream in listener.incoming() {
        match stream {
            Ok(stream) => {
                let root = root.clone();
                std::thread::spawn(move || {
                    if let Err(e) = handle_client(stream, root) {
                        eprintln!("[librarian] Client error: {}", e);
                    }
                });
            }
            Err(e) => eprintln!("[librarian] Accept error: {}", e),
        }
    }
}

fn handle_client(mut stream: UnixStream, root: PathBuf) -> io::Result<()> {
    // 1. Use the Linux Kernel to find out WHO is calling us
    let cred = stream.peer_cred()?;
    let pid = cred.pid();
    
    // 2. Read the process name (e.g., "todo", "yzd", "timeline")
    let module = fs::read_to_string(format!("/proc/{}/comm", pid))
        .unwrap_or_else(|_| "unknown".to_string())
        .trim()
        .to_string();

    // 3. Read the request
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    reader.read_line(&mut line)?;

    let req: Request = match serde_json::from_str(&line) {
        Ok(r) => r,
        Err(e) => {
            let res = Response::Err(format!("invalid request: {}", e));
            let _ = writeln!(stream, "{}", serde_json::to_string(&res)?);
            return Ok(());
        }
    };

    // 4. Process and respond
    let result = process_request(req, &root, &module);
    let res = match result {
        Ok(val) => Response::Ok(val),
        Err(e) => Response::Err(e.to_string()),
    };
    
    writeln!(stream, "{}", serde_json::to_string(&res)?)?;
    Ok(())
}

fn process_request(req: Request, root: &Path, module: &str) -> io::Result<serde_json::Value> {
    match req {
        Request::Get(shelf) => {
            let path = file(root, &shelf)?;
            match fs::read_to_string(&path) {
                Ok(text) => serde_json::from_str(&text).map_err(|e| bad(&shelf, e)),
                Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(serde_json::Value::Null),
                Err(e) => Err(e),
            }
        }
        Request::Records(shelf) => {
            let path = file(root, &shelf)?;
            let text = match fs::read_to_string(&path) {
                Ok(t) => t,
                Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(json!([])),
                Err(e) => return Err(e),
            };
            let mut records = Vec::new();
            for (i, l) in text.lines().enumerate() {
                if l.trim().is_empty() { continue; }
                let v: serde_json::Value = serde_json::from_str(l).map_err(|e| bad(&format!("{shelf} line {}", i + 1), e))?;
                records.push(v);
            }
            Ok(serde_json::to_value(records).unwrap())
        }
        Request::Put(shelf, value) => {
            let path = file(root, &shelf)?;
            let text = serde_json::to_string_pretty(&value).map_err(|e| bad(&shelf, e))?;
            write_atomic(&path, text.as_bytes())?;
            Ok(serde_json::Value::Null)
        }
        Request::AddRecord(shelf, value) => {
            let path = file(root, &shelf)?;
            append_line(&path, &serde_json::to_string(&value).unwrap())?;
            Ok(serde_json::Value::Null)
        }
        Request::ReplaceRecords(shelf, records) => {
            let path = file(root, &shelf)?;
            let mut text = String::new();
            for r in records {
                text.push_str(&serde_json::to_string(&r).unwrap());
                text.push('\n');
            }
            write_atomic(&path, text.as_bytes())?;
            Ok(serde_json::Value::Null)
        }
        Request::AppendNote(folder, name, text) => {
            let dir = path(root, &folder)?;
            fs::create_dir_all(&dir)?;
            let file_path = dir.join(checked_name(&name)?);
            append_line(&file_path, &text)?;
            Ok(serde_json::Value::Null)
        }
        Request::ReadNote(folder, name) => {
            let dir = path(root, &folder)?;
            let text = fs::read_to_string(dir.join(checked_name(&name)?))?;
            Ok(serde_json::Value::String(text))
        }
        Request::ListNotes(folder) => {
            let dir = match path(root, &folder) {
                Ok(p) => match fs::read_dir(p) {
                    Ok(d) => d,
                    Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(json!([])),
                    Err(e) => return Err(e),
                },
                Err(e) => return Err(e),
            };
            let mut names: Vec<String> = dir
                .filter_map(|e| e.ok())
                .filter(|e| e.path().is_file())
                .filter_map(|e| e.file_name().into_string().ok())
                .collect();
            names.sort();
            Ok(serde_json::to_value(names).unwrap())
        }
        Request::Log(action, data) => {
            // The kernel told us who this is. We stamp it automatically.
            let event = json!({
                "time": chrono::Local::now().to_rfc3339(),
                "module": module, 
                "action": action,
                "data": data,
            });
            append_line(&file(root, "events")?, &event.to_string())?;
            Ok(serde_json::Value::Null)
        }
    }
}

// --- Path Helpers ---
fn file(root: &Path, shelf: &str) -> io::Result<PathBuf> {
    let mut p = path(root, shelf)?;
    p.set_extension("json");
    if let Some(parent) = p.parent() { fs::create_dir_all(parent)?; }
    Ok(p)
}

fn path(root: &Path, shelf: &str) -> io::Result<PathBuf> {
    let rel = Path::new(shelf);
    if shelf.is_empty() || !rel.components().all(|c| matches!(c, Component::Normal(_))) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, format!("bad shelf name: {shelf}")));
    }
    Ok(root.join(rel))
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

fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes)?;
    fs::rename(tmp, path)
}

fn bad(what: &str, e: serde_json::Error) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, format!("invalid data in {what}: {e}"))
}
