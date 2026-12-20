//! First step of Diary interpretation. No dictionary, storage, or network access.
//!
//! Token order is the position in the returned vector. Offsets are UTF-8 bytes
//! in the original input, so rules can quote evidence without copying words.

use std::ops::Range;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TokenKind {
    Word,
    Number,
    Punctuation,
    Symbol,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Token<'a> {
    pub text: &'a str,
    pub kind: TokenKind,
    pub start: usize,
}

impl Token<'_> {
    /// Half-open byte range, directly usable as `&input[token.span()]`.
    pub fn span(&self) -> Range<usize> {
        self.start..self.start + self.text.len()
    }
}

/// Split a Diary entry without correcting it. Whitespace separates tokens and
/// can be recovered from the gaps between spans. Keep internal apostrophes.
/// Leave dates, decimals, hyphens and clock times to later rules.
///
/// ```
/// use project::tokenizer::{tokenize, TokenKind};
/// let tokens = tokenize("  I'll read for 2 hours.");
/// assert_eq!(tokens[0].text, "I'll");
/// assert_eq!(tokens[0].start, 2);
/// assert_eq!(tokens[3].kind, TokenKind::Number);
/// ```
pub fn tokenize(input: &str) -> Vec<Token<'_>> {
    use TokenKind::*;
    let mut tokens = Vec::new();
    let mut chars = input.char_indices().peekable();

    while let Some((start, first)) = chars.next() {
        let kind = match first {
            c if c.is_whitespace() => continue,
            c if c.is_alphabetic() => {
                while let Some(&(i, c)) = chars.peek() {
                    // English contractions and possessives, including iOS smart quotes.
                    let internal_quote = matches!(c, '\'' | '’')
                        && input[i + c.len_utf8()..].starts_with(char::is_alphabetic);
                    if !c.is_alphabetic()
                        && !matches!(c, '\u{0300}'..='\u{036f}')
                        && !internal_quote
                    {
                        break;
                    }
                    chars.next();
                }
                Word
            }
            c if c.is_ascii_digit() => {
                while chars.next_if(|(_, c)| c.is_ascii_digit()).is_some() {}
                Number
            }
            '.' | ',' | ':' | ';' | '?' | '!' | '\'' | '"' | '(' | ')' | '[' | ']' | '{' | '}'
            | '-' | '/' | '‘' | '’' | '“' | '”' | '–' | '—' | '…' => Punctuation,
            _ => Symbol,
        };
        let end = chars.peek().map_or(input.len(), |&(i, _)| i);
        tokens.push(Token {
            text: &input[start..end],
            kind,
            start,
        });
    }
    tokens
}

#[cfg(test)]
mod tests {
    use super::{tokenize, TokenKind::*};

    #[test]
    fn keeps_typos_and_surplus_words_for_the_next_stage() {
        let input = "  i plan to go to school tomorrow and read ther e for a 3 hours.";
        let tokens = tokenize(input);
        let words: Vec<_> = tokens.iter().map(|t| t.text).collect();
        assert_eq!(
            words,
            [
                "i", "plan", "to", "go", "to", "school", "tomorrow", "and", "read", "ther", "e",
                "for", "a", "3", "hours", "."
            ]
        );
        assert_eq!(tokens[0].start, 2);
        assert_eq!(tokens[13].kind, Number);
        assert_eq!(tokens[15].kind, Punctuation);
        assert_eq!(&input[tokens[9].start..tokens[10].span().end], "ther e");
    }

    #[test]
    fn whitespace_alone_has_no_tokens() {
        assert!(tokenize("").is_empty());
        assert!(tokenize(" \n\t\r\n\u{a0}").is_empty());
    }

    #[test]
    fn distinguishes_quotes_from_contractions() {
        let tokens = tokenize("‘I’ll’ 'don't' Ahmet’s");
        let words: Vec<_> = tokens.iter().map(|t| t.text).collect();
        assert_eq!(words, ["‘", "I’ll", "’", "'", "don't", "'", "Ahmet’s"]);
        assert_eq!(tokens[1].kind, Word);
        assert_eq!(tokens[2].kind, Punctuation);
    }

    #[test]
    fn numbers_and_delimiters_remain_separate() {
        let tokens = tokenize("09:30–11:00, 2.5h!");
        let parts: Vec<_> = tokens.iter().map(|t| (t.text, t.kind)).collect();
        assert_eq!(
            parts,
            [
                ("09", Number),
                (":", Punctuation),
                ("30", Number),
                ("–", Punctuation),
                ("11", Number),
                (":", Punctuation),
                ("00", Number),
                (",", Punctuation),
                ("2", Number),
                (".", Punctuation),
                ("5", Number),
                ("h", Word),
                ("!", Punctuation)
            ]
        );
    }

    #[test]
    fn byte_spans_preserve_every_non_space_character() {
        let input = "  İstanbul\t📖\n cafe\u{301}  İstanbul?!";
        let tokens = tokenize(input);
        assert_eq!(tokens[1].kind, Symbol);
        assert_eq!(tokens[2].text, "cafe\u{301}");
        let mut cursor = 0;
        for token in tokens {
            assert!(input[cursor..token.start].chars().all(char::is_whitespace));
            assert!(!token.text.is_empty());
            assert_eq!(&input[token.span()], token.text);
            cursor = token.span().end;
        }
        assert_eq!(cursor, input.len());
    }
}
