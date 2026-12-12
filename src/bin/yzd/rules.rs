// The rules engine: one diary line in, suggestions out, driven by the
// hand-written rules.toml. Plain std, no I/O.
//
// Test on its own: rustc --edition 2024 --test src/bin/yzd/rules.rs && ./rules

use std::collections::{BTreeMap, BTreeSet, HashMap};

/// "a" or "a + b" -> what it points to: meaning names, or "suggest <kind> <text>".
pub type Rules = HashMap<String, Vec<String>>;

/// One suggestion a rule asked for.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Fired {
    pub kind: String,
    pub text: String,
    /// The sentence that fired it, for kinds that look at the sentence (done).
    pub sentence: String,
}

/// Meaning -> the words of the sentence that gave it that meaning.
type Facts = BTreeMap<String, BTreeSet<String>>;

/// Run the rules on every sentence of a diary entry.
pub fn run(rules: &Rules, entry: &str) -> Vec<Fired> {
    // A name that any rule points to is a meaning.
    let meanings: BTreeSet<String> = rules
        .values()
        .flatten()
        .filter(|v| suggestion_of(v).is_none())
        .map(|v| words(v))
        .collect();
    let mut fired = BTreeSet::new();
    for sentence in entry.split(['\n', '.', '!', '?', ';']) {
        run_sentence(rules, &meanings, &format!(" {} ", words(sentence)), &mut fired);
    }
    fired.into_iter().collect()
}

fn run_sentence(rules: &Rules, meanings: &BTreeSet<String>, sentence: &str, fired: &mut BTreeSet<Fired>) {
    // Chain: keep applying rules until no new meaning appears.
    let mut facts = Facts::new();
    loop {
        let mut changed = false;
        for (key, values) in rules {
            let Some(origin) = matches(key, meanings, &facts, sentence) else { continue };
            for value in values.iter().filter(|v| suggestion_of(v).is_none()) {
                let known = facts.entry(words(value)).or_default();
                for word in &origin {
                    changed |= known.insert(word.clone());
                }
            }
        }
        if !changed {
            break;
        }
    }
    // Only now, with every meaning known, fill in the suggestions.
    for (key, values) in rules {
        if matches(key, meanings, &facts, sentence).is_none() {
            continue;
        }
        for (kind, template) in values.iter().filter_map(|v| suggestion_of(v)) {
            for text in fill(template, meanings, &facts, sentence) {
                fired.insert(Fired { kind: kind.to_string(), text, sentence: sentence.trim().to_string() });
            }
        }
    }
}

/// If every part of `key` is there, the words behind its last part.
fn matches(key: &str, meanings: &BTreeSet<String>, facts: &Facts, sentence: &str) -> Option<BTreeSet<String>> {
    let mut last = None;
    for part in key.split('+').map(words).filter(|p| !p.is_empty()) {
        last = Some(find(&part, meanings, facts, sentence)?);
    }
    last
}

/// A meaning is looked up in the facts; anything else must be in the sentence.
fn find(name: &str, meanings: &BTreeSet<String>, facts: &Facts, sentence: &str) -> Option<BTreeSet<String>> {
    if meanings.contains(name) {
        facts.get(name).cloned()
    } else if sentence.contains(&format!(" {name} ")) {
        Some(BTreeSet::from([name.to_string()]))
    } else {
        None
    }
}

/// "suggest location {place}" -> ("location", "{place}")
fn suggestion_of(value: &str) -> Option<(&str, &str)> {
    let rest = value.trim().strip_prefix("suggest ")?.trim();
    // "suggest done" has no text
    Some(rest.split_once(' ').map_or((rest, ""), |(kind, text)| (kind, text.trim())))
}

const STOP: [&str; 9] = ["a", "an", "the", "to", "my", "of", "and", "for", "on"];

/// Open todos whose words are all in the sentence. A todo is (id, title).
/// "I finished the dentist call" finds "call the dentist".
pub fn matching_todos<'a>(sentence: &str, todos: &'a [(String, String)]) -> Vec<&'a str> {
    let sentence = words(sentence);
    let have: BTreeSet<String> = sentence.split(' ').map(stem).collect();
    todos
        .iter()
        .filter(|(_, title)| {
            let title = words(title);
            let need: Vec<String> = title.split(' ').filter(|w| !STOP.contains(w)).map(stem).collect();
            !need.is_empty() && need.iter().all(|w| have.contains(w))
        })
        .map(|(id, _)| id.as_str())
        .collect()
}

/// "finished" and "finish" are the same word.
fn stem(word: &str) -> String {
    for suffix in ["ing", "ed", "s"] {
        if let Some(base) = word.strip_suffix(suffix) {
            if base.len() >= 3 {
                return base.to_string();
            }
        }
    }
    word.to_string()
}

/// Replace each {name}; several words for one name give several texts.
fn fill(template: &str, meanings: &BTreeSet<String>, facts: &Facts, sentence: &str) -> Vec<String> {
    let Some((before, rest)) = template.split_once('{') else {
        return vec![template.to_string()];
    };
    let Some((name, after)) = rest.split_once('}') else {
        return vec![template.to_string()];
    };
    let Some(found) = find(&words(name), meanings, facts, sentence) else {
        return Vec::new();
    };
    let tails = fill(after, meanings, facts, sentence);
    found
        .iter()
        .flat_map(|word| tails.iter().map(move |tail| format!("{before}{word}{tail}")))
        .collect()
}

/// Lowercase words separated by single spaces; punctuation is dropped.
fn words(text: &str) -> String {
    text.to_lowercase()
        .replace('’', "'")
        .split(|c: char| !(c.is_alphanumeric() || c == '\''))
        .filter(|w| !w.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rules(list: &[(&str, &[&str])]) -> Rules {
        list.iter()
            .map(|(k, v)| (k.to_string(), v.iter().map(|s| s.to_string()).collect()))
            .collect()
    }

    fn base() -> Rules {
        rules(&[
            ("library", &["place", "study"]),
            ("house", &["place"]),
            ("cleaning", &["activity"]),
            ("i am in + place", &["suggest location {place}"]),
            ("i am + activity", &["suggest activity {activity}"]),
        ])
    }

    fn got(r: &Rules, line: &str) -> Vec<(String, String)> {
        run(r, line).into_iter().map(|f| (f.kind, f.text)).collect()
    }

    fn pair(kind: &str, text: &str) -> (String, String) {
        (kind.into(), text.into())
    }

    #[test]
    fn library_is_a_location() {
        assert_eq!(got(&base(), "I am in a library."), [pair("location", "library")]);
    }

    #[test]
    fn location_and_activity_together() {
        assert_eq!(
            got(&base(), "I am in the house cleaning"),
            [pair("activity", "cleaning"), pair("location", "house")]
        );
    }

    #[test]
    fn results_feed_other_rules() {
        let mut r = base();
        r.extend(rules(&[
            ("i am in + place", &["there"]),
            ("there + study", &["suggest todo log study time at {there}"]),
        ]));
        assert_eq!(got(&r, "i am in the library"), [pair("todo", "log study time at library")]);
    }

    #[test]
    fn a_meaning_name_is_not_a_diary_word() {
        assert!(got(&base(), "I am in a nice place").is_empty());
    }

    #[test]
    fn parts_must_share_a_sentence() {
        assert!(got(&base(), "I am in a hurry. The library is closed").is_empty());
    }

    #[test]
    fn done_has_no_text_and_keeps_the_sentence() {
        let r = rules(&[("i finished", &["suggest done"])]);
        let fired = run(&r, "I finished the dentist call. Nice day");
        assert_eq!(fired.len(), 1);
        assert_eq!((fired[0].kind.as_str(), fired[0].text.as_str()), ("done", ""));
        assert_eq!(fired[0].sentence, "i finished the dentist call");
    }

    #[test]
    fn done_finds_the_open_todo() {
        let todos = vec![
            ("todo-1".to_string(), "call the dentist".to_string()),
            ("todo-2".to_string(), "buy milk".to_string()),
        ];
        assert_eq!(matching_todos("i finished the dentist call", &todos), ["todo-1"]);
        assert_eq!(matching_todos("i called the dentist", &todos), ["todo-1"]);
        assert!(matching_todos("i finished reading", &todos).is_empty());
    }

    #[test]
    fn two_places_give_two_suggestions() {
        assert_eq!(got(&base(), "i am in the house library").len(), 2);
    }
}
