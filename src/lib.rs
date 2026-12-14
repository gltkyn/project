//! Client for the librarian daemon. Any binary in the project can call:
//!
//!     librarian_client::ask("todo:add", "buy milk")?;
//!
//! The librarian then runs whatever ~/YZ/rules.toml says for that event.

/// Send an event to the librarian daemon on 127.0.0.1:3000.
pub fn ask(event: &str, text: &str) -> Result<(), String> {
    // Set by the librarian on every command it spawns; passing it back lets the
    // daemon stop infinite loops (rule runs binary -> binary asks librarian -> ...).
    let depth = std::env::var("LIBRARIAN_DEPTH").unwrap_or_else(|_| "0".into());

    ureq::post(&format!("http://127.0.0.1:3000/event/{event}"))
        .set("X-Requested-With", "fetch")
        .set("X-Librarian-Depth", &depth)
        .send_string(text)
        .map(|_| ())
        .map_err(|e| e.to_string())
}
