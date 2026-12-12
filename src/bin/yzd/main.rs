#![recursion_limit = "512"]

//this is a change.

// yzd: the daemon. Always running. It hosts
//   - the diary inputter (browser page on localhost:3000)
//   - the librarian (the data server for the other bins)
//   - the AI, which is sent every event from the librarian's log
//   - the notifier, which shows the AI's suggestions to you.

mod ai;
mod librarian;
mod notifier;
mod rules;

use project::events;
use project::librarian::Librarian;
use std::thread::sleep;
use std::time::Duration;

use axum::{
    http::{header, HeaderMap, StatusCode},
    response::{Html, IntoResponse},
    routing::{get, post},
    Router,
};
use html::root::Html as Page;

fn page() -> String {
    let doc = Page::builder()
        .lang("en")
        .head(|head| {
            head.meta(|m| m.charset("UTF-8"))
                .link(|l| l.rel("stylesheet").href("/style.css"))
        })
        .body(|body| {
            body.input(|i| i.id("diary").autofocus(true).placeholder("Write..."))
                .script(|s| s.src("/app.js"))
        })
        .build();

    format!("<!DOCTYPE html>\n{doc}")
}

async fn index() -> Html<String> {
    Html(page())
}

async fn style() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "text/css")], include_str!("style.css"))
}

async fn script() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/javascript")],
        include_str!("app.js"),
    )
}

async fn write_entry(body: String) -> std::io::Result<()> {
    tokio::task::spawn_blocking(move || {
        let lib = Librarian::open("yzd")?;
        project::diary::add_entry(&lib, &body)
    })
    .await
    .map_err(std::io::Error::other)?
}

async fn add_diary_entry(headers: HeaderMap, body: String) -> StatusCode {
    // Block cross-origin form posts / no-cors fetches. Only our own app.js
    // sends this header, and custom headers can't be set cross-origin
    // without a preflight — which we don't answer.
    if headers.get("x-requested-with").and_then(|v| v.to_str().ok()) != Some("fetch") {
        return StatusCode::FORBIDDEN;
    }

    match write_entry(body).await {
        Ok(()) => StatusCode::OK,
        Err(e) => {
            eprintln!("failed to write diary entry: {e}");
            StatusCode::INTERNAL_SERVER_ERROR
        }
    }
}

/// One loop for the AI and the notifier: reads each new event once.
fn background() {
    let (ai_lib, note_lib) = match (Librarian::open("ai"), Librarian::open("notification")) {
        (Ok(a), Ok(n)) => (a, n),
        (Err(e), _) | (_, Err(e)) => return eprintln!("[yzd] cannot open library: {e}"),
    };
    let mut ai = ai::Ai::new(ai_lib.clone());
    // The first read is old history: the AI remembers it, nothing reacts to it.
    let mut live = false;

    loop {
        match events::since(&ai_lib, ai.memory.len()) {
            Ok(new) => {
                for event in new {
                    if live {
                        notifier::show(&note_lib, &event);
                    }
                    ai.observe(event, live);
                }
                if live {
                    ai.tick();
                }
                live = true;
            }
            Err(e) => eprintln!("[yzd] cannot read events: {e}"),
        }
        sleep(Duration::from_secs(1));
    }
}

#[tokio::main]
async fn main() {
    // The librarian claims its socket first; ai and notifier connect to it.
    let listener = match librarian::bind() {
        Ok(Some(l)) => l,
        Ok(None) => {
            eprintln!("yzd is already running");
            std::process::exit(0);
        }
        Err(e) => {
            eprintln!("[librarian] cannot bind socket: {e}");
            std::process::exit(1);
        }
    };
    tokio::task::spawn_blocking(move || librarian::serve(listener));
    tokio::task::spawn_blocking(background);

    let app = Router::new()
        .route("/", get(index))
        .route("/style.css", get(style))
        .route("/app.js", get(script))
        .route("/add", post(add_diary_entry));

    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000")
        .await
        .unwrap_or_else(|e| {
            eprintln!("couldn't bind 127.0.0.1:3000: {e} (is another instance running?)");
            std::process::exit(1);
        });

    println!("http://localhost:3000");

    axum::serve(listener, app).await.unwrap();
}
