// Command-line way to talk to the librarian:
//   ask-librarian todo:add buy milk
//   echo "buy milk" | ask-librarian todo:add
use std::io::{IsTerminal, Read};

fn main() {
    let mut args = std::env::args().skip(1);
    let Some(event) = args.next() else {
        eprintln!("usage: ask-librarian <event> [text...]");
        std::process::exit(2);
    };

    let mut text = args.collect::<Vec<_>>().join(" ");
    if text.is_empty() && !std::io::stdin().is_terminal() {
        let _ = std::io::stdin().read_to_string(&mut text);
    }

    match project::ask(&event, &text) {
        Ok(reply) => print!("{reply}"),
        Err(e) => {
            eprintln!("ask-librarian: {e}");
            std::process::exit(1);
        }
    }
}
