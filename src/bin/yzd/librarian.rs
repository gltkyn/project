// The Librarian Server: runs inside yzd as a background task.
use project::protocol::{Envelope, Request, Response};
use serde_json::json;
use std::fs;
use std::io::{self, BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// Claim the socket. `Ok(None)` means another yzd is already serving it.
/// Called before anything else in yzd starts, so the in-process clients
/// (ai, notifier, diary page) find the socket ready instead of spawning a second yzd.
pub fn bind() -> io::Result<Option<UnixListener>> {
    let socket_path = project::librarian::socket_path()?;
    if socket_path.exists() {
        if UnixStream::connect(&socket_path).is_ok() {
            return Ok(None);
        }
        // Stale socket left by a crashed daemon
        fs::remove_file(&socket_path)?;
    }
    let listener = UnixListener::bind(&socket_path)?;
    println!("[librarian] Listening on {:?}", socket_path);
    Ok(Some(listener))
}

pub fn serve(listener: UnixListener) {
    let root = match project::librarian::data_dir() {
        Ok(r) => r,
        Err(e) => return eprintln!("[librarian] no data dir: {e}"),
    };
    for stream in listener.incoming() {
        match stream {
            Ok(stream) => {
                let root = root.clone();
                std::thread::spawn(move || {
                    if let Err(e) = handle_client(stream, &root) {
                        eprintln!("[librarian] Client error: {}", e);
                    }
                });
            }
            Err(e) => eprintln!("[librarian] Accept error: {}", e),
        }
    }
}

fn handle_client(mut stream: UnixStream, root: &Path) -> io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    if reader.read_line(&mut line)? == 0 {
        // A client checking that yzd is alive: it connects and hangs up.
        return Ok(());
    }

    let res = match serde_json::from_str::<Envelope>(&line) {
        Ok(env) => match process_request(env.request, root, &env.module) {
            Ok(val) => Response::Ok(val),
            Err(e) => Response::Err(e.to_string()),
        },
        Err(e) => Response::Err(format!("invalid request: {}", e)),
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
        Request::Records(shelf) => read_records(root, &shelf, 0),
        Request::RecordsFrom(shelf, skip) => read_records(root, &shelf, skip),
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
            // Stamped with the module name the client opened the librarian with.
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

/// One JSON value per line. Skips the first `skip` records without parsing them.
fn read_records(root: &Path, shelf: &str, skip: usize) -> io::Result<serde_json::Value> {
    let path = file(root, shelf)?;
    let text = match fs::read_to_string(&path) {
        Ok(t) => t,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(json!([])),
        Err(e) => return Err(e),
    };
    let mut records = Vec::new();
    for (i, l) in text.lines().enumerate().filter(|(_, l)| !l.trim().is_empty()).skip(skip) {
        let v: serde_json::Value =
            serde_json::from_str(l).map_err(|e| bad(&format!("{shelf} line {}", i + 1), e))?;
        records.push(v);
    }
    Ok(serde_json::Value::Array(records))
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

/// One write() call per line, so two appenders can't interleave half-lines.
fn append_line(path: &Path, line: &str) -> io::Result<()> {
    let mut f = fs::OpenOptions::new().create(true).append(true).open(path)?;
    f.write_all(format!("{line}\n").as_bytes())
}

/// Unique temp name per write, so two writers never share one temp file.
fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    static N: AtomicU64 = AtomicU64::new(0);
    let tmp = path.with_extension(format!("tmp{}", N.fetch_add(1, Ordering::Relaxed)));
    fs::write(&tmp, bytes)?;
    fs::rename(tmp, path)
}

fn bad(what: &str, e: serde_json::Error) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, format!("invalid data in {what}: {e}"))
}
