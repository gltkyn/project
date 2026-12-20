//! Pure, local sentence rules. Never pass diary text to a shell or network.
use super::{schedule::local_time, Settings};
use chrono::{DateTime, Days, Local, NaiveDate, NaiveTime};

#[derive(Debug, PartialEq)]
pub enum Action {
    Task {
        title: String,
        minutes: Option<u32>,
        earliest: Option<DateTime<Local>>,
    },
    Busy {
        title: String,
        start: DateTime<Local>,
        end: DateTime<Local>,
    },
    Complete(String),
    Report(String),
    Unclear(String),
}

pub fn clock(s: &str) -> Option<NaiveTime> {
    NaiveTime::parse_from_str(s, "%H:%M").ok()
}

fn day(s: &str, today: NaiveDate) -> Option<NaiveDate> {
    match s {
        "today" => Some(today),
        "tomorrow" => today.succ_opt(),
        _ => NaiveDate::parse_from_str(s, "%Y-%m-%d").ok(),
    }
}

fn appointment(words: &[&str], today: NaiveDate) -> Option<Action> {
    let (date, rest) = match day(&words.first()?.to_lowercase(), today) {
        Some(date) => (date, &words[1..]),
        None => (today, words),
    };
    let range = rest.first()?.replace(['–', '—'], "-");
    let (from, to, title) = if let Some((a, b)) = range.split_once('-') {
        (a, b, &rest[1..])
    } else if matches!(rest.get(1), Some(&("-" | "–" | "—" | "to"))) {
        (rest[0], *rest.get(2)?, &rest[3..])
    } else {
        return None;
    };
    if !from.contains(':') || !to.contains(':') {
        return None;
    }
    let invalid = || Action::Unclear(words.join(" "));
    let (Some(a), Some(b)) = (clock(from), clock(to)) else {
        return Some(invalid());
    };
    if a == b || title.is_empty() {
        return Some(invalid());
    }
    let until = date.checked_add_days(Days::new(u64::from(b < a)))?;
    Some(match (local_time(date, a), local_time(until, b)) {
        (Some(start), Some(end)) => Action::Busy {
            title: title.join(" "),
            start,
            end,
        },
        _ => invalid(),
    })
}

fn task(mut words: &[&str], now: DateTime<Local>) -> Option<Action> {
    let today = now.date_naive();
    let mut when = None;
    let mut time = None;
    let mut minutes = None;
    let unclear = || Some(Action::Unclear("Check the date, time or duration.".into()));
    loop {
        let last = words.last()?.to_lowercase();
        let n = words.len();
        if let Some(date) = day(&last, today) {
            if when.replace(date).is_some() {
                return unclear();
            }
            words = &words[..n - 1];
        } else if n >= 2
            && matches!(words[n - 2].to_ascii_lowercase().as_str(), "at" | "after")
            && last.contains(':')
        {
            let Some(t) = clock(&last) else {
                return unclear();
            };
            if time.replace(t).is_some() {
                return unclear();
            }
            words = &words[..n - 2];
        } else if n >= 3
            && words[n - 3].eq_ignore_ascii_case("for")
            && matches!(
                last.as_str(),
                "min" | "mins" | "minute" | "minutes" | "h" | "hr" | "hrs" | "hour" | "hours"
            )
        {
            let multiplier = if last.starts_with('h') { 60 } else { 1 };
            let Some(duration) = words[n - 2]
                .parse::<u32>()
                .ok()
                .and_then(|value| value.checked_mul(multiplier))
                .filter(|v| (1..=1440).contains(v))
            else {
                return unclear();
            };
            if minutes.replace(duration).is_some() {
                return unclear();
            }
            words = &words[..n - 3];
        } else {
            break;
        }
    }
    let earliest = if when.is_some() || time.is_some() {
        let mut date = when.unwrap_or(today);
        let at = time.unwrap_or_default();
        if when.is_none() && at < now.time() {
            date = date.succ_opt()?
        }
        let Some(t) = local_time(date, at) else {
            return unclear();
        };
        Some(t)
    } else {
        None
    };
    Some(Action::Task {
        title: words.join(" "),
        minutes,
        earliest,
    })
}

fn sentence(s: &str, now: DateTime<Local>, rules: &Settings) -> Option<Action> {
    let s = s.trim().trim_start_matches(['-', '•', '*']).trim();
    if s.is_empty() || s.ends_with('?') {
        return None;
    }
    let words: Vec<_> = s.split_whitespace().collect();
    if let Some(action) = appointment(&words, now.date_naive()) {
        return Some(action);
    }
    let lower = s.replace('’', "'").to_lowercase();
    let parts: Vec<_> = lower.split_whitespace().collect();
    if let Some((prefix, verb)) = rules
        .finished
        .iter()
        .filter(|(prefix, _)| {
            let prefix = prefix.to_lowercase();
            lower == prefix
                || lower
                    .strip_prefix(&prefix)
                    .is_some_and(|s| s.starts_with(' '))
        })
        .max_by_key(|(p, _)| p.len())
    {
        let object = words[prefix.split_whitespace().count()..].join(" ");
        return Some(Action::Report(format!("{verb} {object}").trim().into()));
    }
    let (count, complete) = rules
        .intent
        .iter()
        .map(|p| (p, false))
        .chain(rules.complete.iter().map(|p| (p, true)))
        .filter_map(|(phrase, done)| {
            let prefix = phrase.to_lowercase();
            let prefix: Vec<_> = prefix.split_whitespace().collect();
            parts.starts_with(&prefix).then_some((prefix.len(), done))
        })
        .max_by_key(|&(n, _)| n)?;
    let rest = &words[count..];
    if rest.is_empty() {
        return None;
    }
    if complete {
        return Some(Action::Complete(rest.join(" ")));
    }
    let explicit = matches!(parts[0], "todo" | "todo:");
    if !explicit
        && (rules
            .exclude_words
            .iter()
            .any(|word| parts[count..].contains(&word.to_lowercase().as_str()))
            || rules
                .exclude_starts
                .iter()
                .any(|word| parts[count] == word.to_lowercase()))
    {
        return None;
    }
    task(rest, now)
}

pub fn interpret(text: &str, now: DateTime<Local>, rules: &Settings) -> Vec<Action> {
    // A period inside a title (1.5, example.org) is not a sentence break.
    let mut chars = text.char_indices().peekable();
    let mut start = 0;
    let mut actions = vec![];
    while let Some((i, ch)) = chars.next() {
        if ch == '\n'
            || ch == ';'
            || (matches!(ch, '.' | '!' | '?')
                && chars.peek().is_none_or(|(_, c)| c.is_whitespace()))
        {
            let end = if ch == '?' { i + 1 } else { i };
            if let Some(action) = sentence(&text[start..end], now, rules) {
                actions.push(action)
            }
            start = i + ch.len_utf8();
        }
    }
    if let Some(action) = sentence(&text[start..], now, rules) {
        actions.push(action)
    }
    actions
}
