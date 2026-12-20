// Small synchronous adapter around the shared Rust tokenizer. No WASI or imports.
#[path = "../src/tokenizer.rs"]
mod tokenizer;
use std::cell::RefCell;
use tokenizer::TokenKind::*;

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<u32>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn input(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|buffer| {
        buffer.resize(len, 0);
        buffer.as_mut_ptr()
    })
}

// Each triple is a half-open UTF-8 byte range followed by a stable kind code.
#[no_mangle]
pub extern "C" fn scan() -> usize {
    OUTPUT.with_borrow_mut(|out| {
        out.clear();
        INPUT.with_borrow(|buffer| {
            if let Ok(text) = std::str::from_utf8(buffer) {
                for t in tokenizer::tokenize(text) {
                    let kind = match t.kind {
                        Word => 0,
                        Number => 1,
                        Punctuation => 2,
                        Symbol => 3,
                    };
                    out.extend([t.start as u32, t.span().end as u32, kind]);
                }
            }
        });
        out.len()
    })
}

#[no_mangle]
pub extern "C" fn output() -> *const u32 {
    OUTPUT.with_borrow(|out| out.as_ptr())
}
