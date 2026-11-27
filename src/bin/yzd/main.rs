#![recursion_limit = "512"]

use std::path::PathBuf;

use axum::{
    http::{header, HeaderMap, StatusCode},
    response::{Html, IntoResponse},
    routing::{get, post},
    Router,
};
use chrono::Local;
use html::root::Html as Page;
use tokio::{fs, io::AsyncWriteExt};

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

async fn write_entry(body: &str) -> std::io::Result<()> {
    let now = Local::now();

    let home = std::env::var("HOME")
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::NotFound, e))?;

    let mut directory = PathBuf::from(home);
    directory.push("YZ");
    directory.push("data");
    directory.push("browser");
    directory.push(now.format("%Y-%m-%d").to_string());
    fs::create_dir_all(&directory).await?;

    // Using %H-%M to avoid illegal ':' character in filenames
    let file = directory.join(format!("{}.diary", now.format("%H-%M")));

    let mut diary = fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(file)
        .await?;

    diary.write_all(format!("{}\n", body.trim()).as_bytes()).await
}

async fn add_diary_entry(headers: HeaderMap, body: String) -> StatusCode {
    // Block cross-origin form posts / no-cors fetches. Only our own app.js
    // sends this header, and custom headers can't be set cross-origin
    // without a preflight — which we don't answer.
    if headers.get("x-requested-with").and_then(|v| v.to_str().ok()) != Some("fetch") {
        return StatusCode::FORBIDDEN;
    }

    match write_entry(&body).await {
        Ok(()) => StatusCode::OK,
        Err(e) => {
            eprintln!("failed to write diary entry: {e}");
            StatusCode::INTERNAL_SERVER_ERROR
        }
    }
}

#[tokio::main]
async fn main() {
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
