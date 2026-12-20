#![recursion_limit = "512"]

//! librarian: a local daemon.
//!  - serves the diary page
//!  - reads / writes files inside the project library directory (and nowhere else)
//!  - receives events (from the page, from other binaries, from its own rules)
//!    and runs the commands that the project library directory/rules.toml attaches to them

use std::{
    collections::{HashMap, VecDeque},
    path::{Component, Path as FsPath, PathBuf},
    process::Stdio,
};

use axum::{
    extract::{Path, Query, Request},
    http::{header, HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
    Router,
};
use chrono::Local;
use serde::Deserialize;
use tokio::{fs, io::AsyncWriteExt};

mod simulation;

const PORT: u16 = 3000;
/// How many events deep a chain (rule -> emit -> rule -> ...) may go.
const MAX_DEPTH: u8 = 5;
/// A rule's command is killed after this long.
const COMMAND_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(30);

/// One line in the project library directory/data/librarian/events.log: what came in, what ran, how it ended.
async fn log(msg: &str) {
    let line = format!("{} {msg}\n", Local::now().format("%Y-%m-%d %H:%M:%S"));
    let dir = library_root().join("data").join("librarian");
    let _ = fs::create_dir_all(&dir).await;
    if let Ok(mut f) = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("events.log"))
        .await
    {
        let _ = f.write_all(line.as_bytes()).await;
    }
}

// ───────────────────────── page ─────────────────────────

async fn index() -> Html<&'static str> {
    Html(include_str!("../../web/index.html"))
}

async fn timeline() -> Response {
    let _guard = simulation::LOCK.lock().await;
    match simulation::refresh().await {
        Ok(view) => ([(header::CACHE_CONTROL, "no-store")], axum::Json(view)).into_response(),
        Err(e) => text_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

async fn style() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/css")],
        include_str!("../../web/style.css"),
    )
}

async fn script() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/javascript")],
        include_str!("../../web/app.js"),
    )
}

// ───────────────────────── guards ─────────────────────────

/// DNS-rebinding guard: only answer requests addressed to localhost.
/// (Without this, a hostile website could point its own domain at 127.0.0.1
/// and read the project library directory through your browser.)
async fn host_guard(req: Request, next: Next) -> Response {
    let ok = req
        .headers()
        .get(header::HOST)
        .and_then(|h| h.to_str().ok())
        .map(|h| h.to_ascii_lowercase())
        .is_some_and(|h| h == format!("localhost:{PORT}") || h == format!("127.0.0.1:{PORT}"));
    if !ok {
        return StatusCode::FORBIDDEN.into_response();
    }
    next.run(req).await
}

/// Block cross-origin form posts / no-cors fetches. Custom headers can't be
/// set cross-origin without a preflight, which we never answer.
fn csrf_ok(headers: &HeaderMap) -> bool {
    headers
        .get("x-requested-with")
        .and_then(|v| v.to_str().ok())
        == Some("fetch")
}

fn depth_of(headers: &HeaderMap) -> u8 {
    headers
        .get("x-librarian-depth")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .unwrap_or(0)
}

fn text_response(status: StatusCode, body: String) -> Response {
    (
        status,
        [
            (header::CONTENT_TYPE, "text/plain; charset=utf-8"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        body,
    )
        .into_response()
}

// ───────────────────────── the project library directory files ─────────────────────────

/// The service sets LIBRARIAN_LIBRARY to the project's library/ directory.
/// When run manually from the project root, fall back to ./library.
fn library_root() -> PathBuf {
    match std::env::var_os("LIBRARIAN_LIBRARY") {
        Some(path) if !path.is_empty() => PathBuf::from(path),
        _ => std::env::current_dir()
            .expect("could not determine current directory")
            .join("library"),
    }
}

async fn canonical_root() -> Option<PathBuf> {
    fs::canonicalize(library_root()).await.ok()
}

/// Existing file or directory inside the project library directory. `..` and symlinks that lead out are refused.
async fn safe_read_path(rel: &str) -> Option<PathBuf> {
    let root = canonical_root().await?;
    let full = fs::canonicalize(root.join(rel)).await.ok()?;
    full.starts_with(&root).then_some(full)
}

/// Relative, no "..", no ".", not empty.
fn clean_rel(rel: &FsPath) -> bool {
    !rel.as_os_str().is_empty() && rel.components().all(|c| matches!(c, Component::Normal(_)))
}

/// A path inside the project library directory that may not exist yet (parent folders get created).
async fn safe_write_path(rel: &str) -> Option<PathBuf> {
    let rel = FsPath::new(rel);
    if !clean_rel(rel) {
        return None;
    }
    let root = canonical_root().await?;
    let mut parent = root.clone();
    // Check each existing parent before creating anything beneath it.
    for part in rel.parent()?.components() {
        parent.push(part);
        match fs::create_dir(&parent).await {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(_) => return None,
        }
        parent = fs::canonicalize(parent).await.ok()?;
        if !parent.starts_with(&root) {
            return None;
        }
    }
    let target = parent.join(rel.file_name()?);
    // Never write through a symlink; it could point anywhere.
    match fs::symlink_metadata(&target).await {
        Ok(meta) if !meta.is_file() => return None,
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => return None,
        _ => {}
    }
    Some(target)
}

#[derive(Deserialize)]
struct PathQuery {
    path: Option<String>,
}

// GET /read?path=data/browser   -> directory listing (folders end with /)
// GET /read?path=rules.toml     -> file contents
async fn read(Query(q): Query<PathQuery>) -> Response {
    let Some(p) = safe_read_path(q.path.as_deref().unwrap_or("")).await else {
        return text_response(StatusCode::NOT_FOUND, "not found".into());
    };

    let is_dir = fs::metadata(&p).await.map(|m| m.is_dir()).unwrap_or(false);
    if is_dir {
        let mut names = vec![];
        if let Ok(mut rd) = fs::read_dir(&p).await {
            while let Ok(Some(e)) = rd.next_entry().await {
                let mut name = e.file_name().to_string_lossy().to_string();
                if e.file_type().await.map(|t| t.is_dir()).unwrap_or(false) {
                    name.push('/');
                }
                names.push(name);
            }
        }
        names.sort();
        text_response(StatusCode::OK, names.join("\n"))
    } else {
        match fs::read_to_string(&p).await {
            Ok(s) => text_response(StatusCode::OK, s),
            Err(_) => text_response(StatusCode::INTERNAL_SERVER_ERROR, "read failed".into()),
        }
    }
}

#[derive(Deserialize)]
struct WriteQuery {
    path: String,
    mode: Option<String>, // "append" (default) or "replace"
}

// POST /write?path=notes/a.txt&mode=append   body = text
async fn write(Query(q): Query<WriteQuery>, headers: HeaderMap, body: String) -> StatusCode {
    if !csrf_ok(&headers) {
        return StatusCode::FORBIDDEN;
    }
    // What the librarian runs must stay under your control: edit rules.toml in
    // your editor, not through the web.
    if FsPath::new(&q.path) == FsPath::new("rules.toml") {
        return StatusCode::FORBIDDEN;
    }
    let replace = match q.mode.as_deref() {
        None | Some("append") => false,
        Some("replace") => true,
        _ => return StatusCode::BAD_REQUEST,
    };
    let Some(target) = safe_write_path(&q.path).await else {
        return StatusCode::FORBIDDEN;
    };

    let Some(root) = canonical_root().await else {
        return StatusCode::FORBIDDEN;
    };
    let relative = target.strip_prefix(&root).unwrap_or(&target);
    if relative.starts_with("data/librarian")
        || relative.starts_with("data/browser")
        || matches!(relative.to_str(), Some("rules.toml" | "simulation.toml"))
    {
        return StatusCode::FORBIDDEN;
    }
    let _guard = simulation::LOCK.lock().await;
    let result = async {
        if replace {
            fs::write(&target, body.as_bytes()).await
        } else {
            let mut f = fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(&target)
                .await?;
            f.write_all(body.as_bytes()).await?;
            if !body.ends_with('\n') {
                f.write_all(b"\n").await?;
            }
            Ok(())
        }
    }
    .await;

    match result {
        Ok(()) => {
            if matches!(
                relative.to_str(),
                Some("data/todo/stream.jsonl" | "data/blocks.json")
            ) {
                if let Err(e) = simulation::refresh().await {
                    // The append succeeded. Do not invite duplicate retries.
                    eprintln!("Timeline sync pending: {e}");
                    return StatusCode::ACCEPTED;
                }
            }
            StatusCode::OK
        }
        Err(e) => {
            eprintln!("write {}: {e}", q.path);
            StatusCode::INTERNAL_SERVER_ERROR
        }
    }
}

// ───────────────────────── ids ─────────────────────────

/// One id at a time, so two callers can never get the same number.
static ID_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[derive(Deserialize)]
struct IdQuery {
    stream: String,
}

/// Highest N among ids "<stream>-N" already in the stream (for streams that
/// existed before the counter file did).
async fn highest_id(stream: &str) -> u64 {
    let Some(p) = safe_read_path(&format!("data/{stream}/stream.jsonl")).await else {
        return 0;
    };
    let text = fs::read_to_string(p).await.unwrap_or_default();
    let prefix = format!("{stream}-");
    text.lines()
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok())
        .filter_map(|v| {
            v.get("id")?
                .as_str()?
                .strip_prefix(prefix.as_str())?
                .parse()
                .ok()
        })
        .max()
        .unwrap_or(0)
}

// POST /next-id?stream=todo   -> "todo-7"
async fn next_id(Query(q): Query<IdQuery>, headers: HeaderMap) -> Response {
    if !csrf_ok(&headers) {
        return text_response(
            StatusCode::FORBIDDEN,
            "missing X-Requested-With: fetch".into(),
        );
    }
    let ok = !q.stream.is_empty()
        && q.stream.len() <= 64
        && q.stream
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !ok {
        return text_response(StatusCode::BAD_REQUEST, "bad stream name".into());
    }

    match allocate_id(&q.stream).await {
        Ok(id) => text_response(StatusCode::OK, format!("{id}\n")),
        Err(e) => text_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()),
    }
}

async fn allocate_id(stream: &str) -> std::io::Result<String> {
    let _guard = ID_LOCK.lock().await;
    let counter = format!("data/{stream}/counter");
    let current = match safe_read_path(&counter).await {
        Some(p) => fs::read_to_string(p)
            .await?
            .trim()
            .parse::<u64>()
            .map_err(std::io::Error::other)?,
        None => 0,
    };
    let next = current
        .max(highest_id(stream).await)
        .checked_add(1)
        .ok_or_else(|| std::io::Error::other("ID overflow"))?;
    simulation::replace(&counter, &next.to_string()).await?;
    Ok(format!("{stream}-{next}"))
}

// ───────────────────────── rules / events ─────────────────────────

#[derive(Deserialize, Default)]
struct Rules {
    #[serde(default)]
    rule: Vec<Rule>,
}

#[derive(Deserialize)]
struct Rule {
    /// Event name, e.g. "diary:add". A trailing * matches a prefix: "diary:*", "*".
    on: String,
    /// Only fire if the text starts with this (e.g. "todo "). Then {rest} is the text after it.
    prefix: Option<String>,
    /// Command to spawn: [program, arg, ...]. No shell. {text} {rest} {event} are filled in.
    run: Option<Vec<String>>,
    /// Event to raise next (goes through the same rules, and built-in actions).
    emit: Option<String>,
    /// Text for the emitted event. Defaults to the current text.
    text: Option<String>,
}

fn event_matches(pattern: &str, event: &str) -> bool {
    match pattern.strip_suffix('*') {
        Some(p) => event.starts_with(p),
        None => pattern == event,
    }
}

/// Replace {name} placeholders in one pass, so a value that itself contains
/// "{text}" is never expanded again.
fn fill(s: &str, vars: &HashMap<&str, &str>) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('{') {
        out.push_str(&rest[..i]);
        let after = &rest[i + 1..];
        match after.find('}') {
            Some(j) if vars.contains_key(&after[..j]) => {
                out.push_str(vars[&after[..j]]);
                rest = &after[j + 1..];
            }
            _ => {
                out.push('{');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

async fn load_rules() -> Rules {
    let Ok(text) = fs::read_to_string(library_root().join("rules.toml")).await else {
        return Rules::default();
    };
    match toml::from_str(&text) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("rules.toml: {e}");
            Rules::default()
        }
    }
}

/// Actions the librarian does itself, before/besides rules.
async fn run_builtin(event: &str, text: &str) -> std::io::Result<String> {
    match event {
        "diary:add" if !text.trim().is_empty() => simulation::builtin(event, text).await,
        "todo:done" | "todo:remove" | "todo:minutes" | "todo:later" => {
            simulation::builtin(event, text.trim()).await
        }
        _ => Ok(String::new()),
    }
}

// Existing installs may still have the original sample command. The built-in
// interpreter now handles that prefix without requiring a todo binary on PATH.
fn legacy_diary_rule(r: &Rule) -> bool {
    r.on == "diary:add"
        && r.prefix.as_deref() == Some("todo ")
        && r.run
            .as_ref()
            .is_some_and(|args| args == &["todo", "add", "{rest}"])
}

/// Run one rule command to the end (one by one), return what it printed.
async fn run_command(event: &str, text: &str, depth: u8, argv: Vec<String>) -> String {
    let Some((prog, args)) = argv.split_first() else {
        return String::new();
    };
    let run = tokio::process::Command::new(prog)
        .args(args)
        .current_dir(library_root())
        .env("LIBRARIAN_EVENT", event)
        .env("LIBRARIAN_TEXT", text)
        .env("LIBRARIAN_DEPTH", (depth + 1).to_string())
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .output();

    let (note, out) = match tokio::time::timeout(COMMAND_TIMEOUT, run).await {
        Ok(Ok(o)) => {
            let mut out = String::from_utf8_lossy(&o.stdout).into_owned();
            out.push_str(&String::from_utf8_lossy(&o.stderr));
            (format!("{prog} exited with {}", o.status), out)
        }
        Ok(Err(e)) => (
            format!("can't run {prog}: {e}"),
            format!("can't run {prog}: {e}\n"),
        ),
        Err(_) => (
            format!("{prog} timed out"),
            format!("{prog} timed out after {}s\n", COMMAND_TIMEOUT.as_secs()),
        ),
    };
    log(&format!("[{event}] {note}")).await;
    out
}

/// The one door everything goes through: page, other binaries, rules.
async fn dispatch(event: String, text: String, depth: u8) -> std::io::Result<String> {
    log(&format!("[{event}] in (depth {depth})")).await;
    // Built-in action of the incoming event. A failure here is reported to the caller.
    let mut reply = run_builtin(&event, &text).await?;

    let rules = load_rules().await; // re-read every time: edits apply immediately
    let mut queue = VecDeque::from([(event, text, depth)]);
    let mut first = true;

    while let Some((ev, text, depth)) = queue.pop_front() {
        if depth > MAX_DEPTH {
            eprintln!("[{ev}] chain too deep, stopped");
            continue;
        }
        if !first {
            // Events raised by rules get their built-in actions too.
            match run_builtin(&ev, &text).await {
                Ok(out) => reply.push_str(&out),
                Err(e) => reply.push_str(&format!("[{ev}] failed: {e}\n")),
            }
        }
        first = false;

        for r in rules.rule.iter().filter(|r| event_matches(&r.on, &ev)) {
            let rest = match &r.prefix {
                Some(p) => match text.strip_prefix(p.as_str()) {
                    Some(x) => x.trim(),
                    None => continue,
                },
                None => text.as_str(),
            };
            let vars = HashMap::from([
                ("text", text.as_str()),
                ("rest", rest),
                ("event", ev.as_str()),
            ]);

            if let Some(run) = r.run.as_ref().filter(|_| !legacy_diary_rule(r)) {
                let argv = run.iter().map(|a| fill(a, &vars)).collect();
                reply.push_str(&run_command(&ev, &text, depth, argv).await);
            }
            if let Some(next) = &r.emit {
                let next_text = match &r.text {
                    Some(t) => fill(t, &vars),
                    None => text.clone(),
                };
                queue.push_back((fill(next, &vars), next_text, depth + 1));
            }
        }
    }
    Ok(if reply.is_empty() {
        "ok\n".into()
    } else {
        reply
    })
}

async fn handle_event(name: String, headers: HeaderMap, body: String) -> Response {
    let say = |status: StatusCode, msg: &str| text_response(status, msg.to_string());
    if !csrf_ok(&headers) {
        return say(StatusCode::FORBIDDEN, "missing X-Requested-With: fetch");
    }
    let depth = depth_of(&headers);
    if depth > MAX_DEPTH {
        return say(StatusCode::LOOP_DETECTED, "chain too deep");
    }
    let valid_name = !name.is_empty()
        && name.len() <= 64
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, ':' | '-' | '_' | '.'));
    if !valid_name {
        return say(StatusCode::BAD_REQUEST, "bad event name");
    }

    let text = if name == "diary:add" {
        body
    } else {
        body.trim().to_string()
    };
    match dispatch(name.clone(), text, depth).await {
        Ok(reply) => text_response(StatusCode::OK, reply),
        Err(e) => {
            eprintln!("[{name}] {e}");
            log(&format!("[{name}] failed: {e}")).await;
            text_response(StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
        }
    }
}

// POST /add  (what app.js sends)  ==  POST /event/diary:add
async fn add_diary_entry(headers: HeaderMap, body: String) -> Response {
    handle_event("diary:add".into(), headers, body).await
}

// POST /event/todo:add   body = the text   -> reply = what the rules' commands printed
async fn event(Path(name): Path<String>, headers: HeaderMap, body: String) -> Response {
    handle_event(name, headers, body).await
}

// ───────────────────────── main ─────────────────────────

#[tokio::main]
async fn main() {
    // Commands run with the project library directory as working directory, so it must exist.
    if let Err(e) = fs::create_dir_all(library_root().join("data")).await {
        eprintln!("couldn't create {}: {e}", library_root().display());
        std::process::exit(1);
    }

    let app = Router::new()
        .route("/", get(index))
        .route("/style.css", get(style))
        .route("/app.js", get(script))
        .route("/add", post(add_diary_entry))
        .route("/timeline", get(timeline))
        .route("/event/:name", post(event))
        .route("/read", get(read))
        .route("/write", post(write))
        .route("/next-id", post(next_id))
        .layer(middleware::from_fn(host_guard));

    let listener = tokio::net::TcpListener::bind(("127.0.0.1", PORT))
        .await
        .unwrap_or_else(|e| {
            eprintln!("couldn't bind 127.0.0.1:{PORT}: {e} (is another instance running?)");
            std::process::exit(1);
        });

    // Recover pending entries and refresh the rolling horizon even without a tab.
    tokio::spawn(async {
        let mut tick = tokio::time::interval(std::time::Duration::from_secs(60));
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tick.tick().await;
            let _guard = simulation::LOCK.lock().await;
            if let Err(e) = simulation::refresh().await {
                eprintln!("Timeline sync pending: {e}");
            }
        }
    });
    println!("http://localhost:{PORT}");

    axum::serve(listener, app).await.unwrap();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn event_patterns() {
        assert!(event_matches("diary:add", "diary:add"));
        assert!(!event_matches("diary:add", "diary:added"));
        assert!(event_matches("diary:*", "diary:add"));
        assert!(event_matches("*", "anything"));
        assert!(!event_matches("log:*", "diary:add"));
    }

    #[test]
    fn fill_is_single_pass() {
        let vars = HashMap::from([("text", "{rest}"), ("rest", "x")]);
        assert_eq!(fill("a {text} b", &vars), "a {rest} b");
        assert_eq!(fill("{unknown} {", &vars), "{unknown} {");
    }

    #[test]
    fn rules_parse() {
        let r: Rules = toml::from_str(include_str!("../../rules.example.toml")).unwrap();
        assert_eq!(r.rule.len(), 1);
        assert_eq!(r.rule[0].on, "todo:add");
    }

    #[test]
    fn only_clean_relative_paths() {
        assert!(clean_rel(FsPath::new("data/todo/stream.jsonl")));
        assert!(!clean_rel(FsPath::new("")));
        assert!(!clean_rel(FsPath::new("../x")));
        assert!(!clean_rel(FsPath::new("/etc/passwd")));
        assert!(!clean_rel(FsPath::new("./a")));
    }
}
