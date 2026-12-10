// The AI's rules, read from the "rules" folder through the librarian.
// The format is documented at the top of rules.toml.

use project::dictionary::{Dictionary, Entry, Kind};
use project::librarian::Librarian;
use serde::Deserialize;
use std::collections::{HashSet, VecDeque};

const FOLDER: &str = "rules";
const FILE: &str = "rules.toml";
pub const DEFAULT: &str = include_str!("../../../rules.toml");

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rules {
    max_chain: usize,
    pub diary: Diary,
    #[serde(default)]
    rule: Vec<Rule>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Diary {
    split_on: Vec<String>,
    strip: String,
    trim_end: String,
    unmatched: Unmatched,
    unmatched_min_chars: usize,
    pub auto_accept_all: bool,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Unmatched {
    Todo,
    Ignore,
}

#[derive(Deserialize, Default, PartialEq, Clone, Copy)]
#[serde(rename_all = "snake_case")]
pub enum On {
    #[default]
    Diary,
    Todo,
}

#[derive(Deserialize, Clone, Copy)]
#[serde(deny_unknown_fields)]
pub struct Place {
    pub hours: u32,
    pub from: u32,
    pub until: u32,
}

#[derive(Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
struct Rule {
    name: String,
    #[serde(rename = "about")]
    _about: String,
    on: On,
    phrase: Vec<String>,
    word: Vec<String>,
    meaning: Vec<String>,
    means: Vec<String>,
    todo: Option<String>,
    message: Option<String>,
    place: Option<Place>,
    ignore: bool,
    auto: bool,
}

/// One thing the rules want to suggest.
pub struct Outcome {
    pub what: What,
    pub auto: bool,
}

pub enum What {
    Todo(String),
    Message(String),
    Place(Place),
}

type Captures = Vec<(String, String)>;

impl Rules {
    /// The file plus the personal dictionary.
    pub fn load(lib: &Librarian) -> Result<Rules, String> {
        let text = lib.read_note(FOLDER, FILE).map_err(|e| e.to_string())?;
        let mut rules = Self::parse(&text)?;
        let words = Dictionary::all(lib).map_err(|e| e.to_string())?;
        rules.rule.extend(words.into_iter().map(from_word));
        Ok(rules)
    }

    fn parse(text: &str) -> Result<Rules, String> {
        let rules: Rules = toml::from_str(text).map_err(|e| e.to_string())?;
        let mut names = HashSet::new();
        for r in &rules.rule {
            r.check()?;
            if !names.insert(r.name.as_str()) {
                return Err(format!("two rules are named \"{}\"", r.name));
            }
        }
        Ok(rules)
    }

    /// Diary entry → candidate fragments.
    pub fn split<'a>(&self, text: &'a str) -> Vec<&'a str> {
        let mut parts = vec![text];
        for sep in self.diary.split_on.iter().filter(|s| !s.is_empty()) {
            parts = parts.iter().flat_map(|p| p.split(sep.as_str())).collect();
        }
        parts
            .into_iter()
            .map(|p| p.trim().trim_start_matches(|c| self.diary.strip.contains(c)).trim())
            .filter(|p| !p.is_empty())
            .collect()
    }

    /// Run one input through the rules, following the chain of meanings.
    pub fn apply(&self, on: On, input: &str) -> Vec<Outcome> {
        let text = input.trim_end_matches(|c| self.diary.trim_end.contains(c)).trim();
        let mut found = Vec::new();
        let mut seen = HashSet::new();
        let mut queue = VecDeque::from([(None::<String>, 0)]);

        while let Some((meaning, depth)) = queue.pop_front() {
            for rule in &self.rule {
                let caps = match &meaning {
                    None => rule.match_input(on, text),
                    Some(m) => rule.match_meaning(m),
                };
                let Some(caps) = caps else { continue };
                if rule.ignore {
                    return Vec::new();
                }
                rule.results(&caps, text, &mut found);
                if depth < self.max_chain {
                    for next in rule.means.iter().map(|t| fill(t, &caps, text)) {
                        if seen.insert(next.to_lowercase()) {
                            queue.push_back((Some(next), depth + 1));
                        }
                    }
                }
            }
        }

        if found.is_empty() && on == On::Diary && self.is_unmatched_todo(input) {
            found.push(Outcome { what: What::Todo(input.to_string()), auto: false });
        }
        found
    }

    fn is_unmatched_todo(&self, input: &str) -> bool {
        self.diary.unmatched == Unmatched::Todo
            && input.chars().count() >= self.diary.unmatched_min_chars
    }
}

impl Rule {
    fn check(&self) -> Result<(), String> {
        let bad = |why: &str| Err(format!("rule \"{}\": {why}", self.name));
        let from_diary = self.on == On::Diary && self.meaning.is_empty();
        if self.name.is_empty() {
            return bad("needs a name");
        }
        if from_diary && self.phrase.is_empty() && self.word.is_empty() {
            return bad("needs phrase, word or meaning");
        }
        if self.means.is_empty() && self.todo.is_none() && self.message.is_none()
            && self.place.is_none() && !self.ignore
        {
            return bad("has no result");
        }
        if from_diary && self.place.is_some() {
            return bad("place needs on = \"todo\"");
        }
        if self.on == On::Todo && self.todo.is_some() {
            return bad("a todo rule cannot create todos (it would loop)");
        }
        if let Some(p) = self.place {
            if p.hours == 0 || p.until > 24 {
                return bad("place needs hours >= 1 and until <= 24");
            }
        }
        Ok(())
    }

    fn match_input(&self, on: On, text: &str) -> Option<Captures> {
        if self.on != on || !self.meaning.is_empty() {
            return None;
        }
        if self.phrase.is_empty() && self.word.is_empty() {
            return Some(Vec::new());
        }
        self.phrase
            .iter()
            .find_map(|p| capture(p, text))
            .or_else(|| self.word.iter().any(|w| has_word(text, w)).then(Vec::new))
    }

    fn match_meaning(&self, meaning: &str) -> Option<Captures> {
        self.meaning.iter().find_map(|p| capture(p, meaning))
    }

    fn results(&self, caps: &Captures, text: &str, found: &mut Vec<Outcome>) {
        let auto = self.auto;
        if let Some(t) = &self.todo {
            found.push(Outcome { what: What::Todo(fill(t, caps, text)), auto });
        }
        if let Some(m) = &self.message {
            found.push(Outcome { what: What::Message(fill(m, caps, text)), auto });
        }
        if let Some(p) = self.place {
            found.push(Outcome { what: What::Place(p), auto });
        }
    }
}

/// A dictionary entry is a whole-fragment rule.
fn from_word(e: Entry) -> Rule {
    let todo = match e.kind {
        Kind::Expand => Some(e.expansion),
        Kind::Pin => Some(e.trigger.clone()),
        Kind::Ignore => None,
    };
    Rule {
        name: format!("dict-{}", e.id),
        phrase: vec![e.trigger],
        ignore: e.kind == Kind::Ignore,
        auto: e.auto_accept,
        todo,
        ..Rule::default()
    }
}

/// "i am in {where}" against "I am in a library" → where = "a library".
fn capture(pattern: &str, text: &str) -> Option<Captures> {
    let Some((literal, rest)) = pattern.split_once('{') else {
        return (strip_start(text, pattern) == Some("")).then(Vec::new);
    };
    let (name, tail) = rest.split_once('}')?;
    let text = strip_start(text, literal)?;
    for (i, c) in text.char_indices() {
        let (value, after) = text.split_at(i + c.len_utf8());
        if value.trim().is_empty() {
            continue;
        }
        if let Some(mut caps) = capture(tail, after) {
            caps.push((name.to_string(), value.trim().to_string()));
            return Some(caps);
        }
    }
    None
}

/// `strip_prefix` that ignores case.
fn strip_start<'a>(text: &'a str, prefix: &str) -> Option<&'a str> {
    let mut rest = text.chars();
    for p in prefix.chars() {
        if !rest.next()?.to_lowercase().eq(p.to_lowercase()) {
            return None;
        }
    }
    Some(rest.as_str())
}

fn words(s: &str) -> Vec<String> {
    s.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_lowercase)
        .collect()
}

fn has_word(text: &str, needle: &str) -> bool {
    let needle = words(needle);
    !needle.is_empty() && words(text).windows(needle.len()).any(|w| w == needle)
}

fn fill(template: &str, caps: &Captures, text: &str) -> String {
    let mut out = template.to_string();
    for (name, value) in caps {
        out = out.replace(&format!("{{{name}}}"), value);
    }
    out.replace("{text}", text)
}
