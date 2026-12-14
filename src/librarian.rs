//! Talking to the librarian daemon. Nothing here touches ~/YZ directly.

const BASE: &str = "http://127.0.0.1:3000";

pub type Result<T> = std::result::Result<T, String>;

fn describe(e: ureq::Error) -> String {
    match e {
        ureq::Error::Status(code, resp) => format!(
            "librarian answered {code}: {}",
            resp.into_string().unwrap_or_default().trim()
        ),
        other => format!("can't reach the librarian at {BASE} ({other}). Is it running?"),
    }
}

/// Send an event to the librarian and return its reply (the output of the
/// commands its rules ran, or "ok").
pub fn ask(event: &str, text: &str) -> Result<String> {
    // Set by the librarian on every command it spawns; passing it back lets the
    // daemon stop infinite loops (rule runs binary -> binary asks librarian -> ...).
    let depth = std::env::var("LIBRARIAN_DEPTH").unwrap_or_else(|_| "0".into());

    ureq::post(&format!("{BASE}/event/{event}"))
        .set("X-Requested-With", "fetch")
        .set("X-Librarian-Depth", &depth)
        .send_string(text)
        .map_err(describe)?
        .into_string()
        .map_err(|e| e.to_string())
}

/// An append-only stream of lines the librarian keeps for one program,
/// stored at ~/YZ/data/<name>/stream.jsonl.
pub struct Librarian {
    name: String,
    path: String,
}

impl Librarian {
    pub fn open(stream: &str) -> Result<Self> {
        let ok = !stream.is_empty()
            && stream.len() <= 64
            && stream
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        if !ok {
            return Err(format!("bad stream name: {stream:?}"));
        }
        Ok(Self {
            name: stream.to_string(),
            path: format!("data/{stream}/stream.jsonl"),
        })
    }

    /// A fresh id like "todo-7", handed out by the librarian so two programs
    /// can never get the same one.
    pub fn next_id(&self) -> Result<String> {
        ureq::post(&format!("{BASE}/next-id"))
            .query("stream", &self.name)
            .set("X-Requested-With", "fetch")
            .call()
            .map_err(describe)?
            .into_string()
            .map(|s| s.trim().to_string())
            .map_err(|e| e.to_string())
    }

    /// Append one line (the librarian adds the newline).
    pub fn append(&self, line: &str) -> Result<()> {
        if line.contains('\n') {
            return Err("a stream line must be a single line".into());
        }
        ureq::post(&format!("{BASE}/write"))
            .query("path", &self.path)
            .query("mode", "append")
            .set("X-Requested-With", "fetch")
            .send_string(line)
            .map(|_| ())
            .map_err(describe)
    }

    /// All lines so far. A stream that doesn't exist yet is empty.
    pub fn lines(&self) -> Result<Vec<String>> {
        match ureq::get(&format!("{BASE}/read"))
            .query("path", &self.path)
            .call()
        {
            Ok(resp) => Ok(resp
                .into_string()
                .map_err(|e| e.to_string())?
                .lines()
                .map(String::from)
                .collect()),
            Err(ureq::Error::Status(404, _)) => Ok(vec![]),
            Err(e) => Err(describe(e)),
        }
    }
}
