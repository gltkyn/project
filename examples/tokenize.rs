//! Read a sample from stdin, print its tokens, and leave the Library untouched.
//! Run with `cargo run --quiet --example tokenize`. End input with Ctrl-D on Linux.
use project::tokenizer::tokenize;
use std::io::{self, Read};

fn main() -> io::Result<()> {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input)?;
    for (index, token) in tokenize(&input).iter().enumerate() {
        println!(
            "{index}\t{:?}\t{:?}\t{:?}",
            token.kind,
            token.span(),
            token.text
        );
    }
    Ok(())
}
