//! Client side of the project. Every binary talks to the librarian daemon
//! (127.0.0.1:3000); only the librarian touches ~/YZ.
//! ```ignore
//!     project::ask("todo:add", "buy milk")?;          // raise an event
//!     let lib = project::librarian::Librarian::open("todo")?; // read/append a stream
//! ```

pub mod librarian;
pub mod todo;
pub mod tokenizer;

pub use librarian::ask;
