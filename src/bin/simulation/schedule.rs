//! Times are local wall times at the edges, elapsed minutes inside the planner.
//! A gap is half open: a task may start exactly when another block ends.
use super::{interpret::clock, Settings};
use chrono::{DateTime, Datelike, Days, Duration, Local, NaiveDate, NaiveTime, TimeZone, Timelike};
use project::todo::Todo;
use serde::{Deserialize, Serialize};
use std::io::{self, Error};

pub type Instant = DateTime<Local>;

pub fn local_time(date: NaiveDate, time: NaiveTime) -> Option<Instant> {
    // Neither silently shift a nonexistent time nor pick one of two ambiguous times.
    Local.from_local_datetime(&date.and_time(time)).single()
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
pub struct Block {
    pub id: String,
    pub title: String,
    pub start: Instant,
    pub end: Instant,
    pub todo_id: Option<String>,
    pub reminder: bool,
}

impl Block {
    fn overlaps(&self, other: &Block) -> bool {
        self.start < other.end && other.start < self.end
    }
}

// Compatibility with the existing newline-delimited library/data/blocks.json.
// A timed diary entry is an independent reservation, never a task completion.
#[derive(Deserialize, Serialize)]
pub struct Reservation {
    pub id: u64,
    pub date: NaiveDate,
    pub start_hour: f64,
    pub end_hour: f64,
    pub title: String,
    #[serde(default)]
    pub done: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
}

impl Reservation {
    pub fn new(id: u64, title: String, start: Instant, end: Instant, source: String) -> Self {
        let hour = |at: Instant| at.time().num_seconds_from_midnight() as f64 / 3600.;
        Self {
            id,
            date: start.date_naive(),
            start_hour: hour(start),
            end_hour: hour(end),
            title,
            done: false,
            source: Some(source),
        }
    }

    pub fn block(&self) -> io::Result<Block> {
        let invalid = || {
            Error::other(format!(
                "Invalid date or time in blocks.json, block {}",
                self.id
            ))
        };
        if !(0.0..24.0).contains(&self.start_hour)
            || !(0.0..=24.0).contains(&self.end_hour)
            || self.start_hour == self.end_hour
        {
            return Err(invalid());
        }
        let base = self.date.and_time(NaiveTime::MIN);
        let at = |hours: f64| {
            let t = base.checked_add_signed(Duration::minutes((hours * 60.).round() as i64))?;
            local_time(t.date(), t.time())
        };
        let start = at(self.start_hour).ok_or_else(invalid)?;
        let end = at(if self.end_hour < self.start_hour {
            self.end_hour + 24.
        } else {
            self.end_hour
        })
        .ok_or_else(invalid)?;
        if start >= end {
            return Err(invalid());
        }
        Ok(Block {
            id: format!("block-{}", self.id),
            title: self.title.clone(),
            start,
            end,
            todo_id: None,
            reminder: false,
        })
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Window {
    days: Vec<u32>,
    start: String,
    end: String,
}

type Slot = (Instant, Instant);

pub fn windows(settings: &Settings, now: Instant) -> io::Result<Vec<Slot>> {
    let mut slots = vec![];
    for window in &settings.windows {
        let invalid = || {
            Error::other(
                "Check simulation.toml windows, use weekday 1–7 and increasing HH:MM values",
            )
        };
        let start = clock(&window.start).ok_or_else(invalid)?;
        let midnight = window.end == "24:00";
        let end = if midnight {
            NaiveTime::MIN
        } else {
            clock(&window.end).ok_or_else(invalid)?
        };
        if (!midnight && end <= start) || window.days.iter().any(|d| !(1..=7).contains(d)) {
            return Err(invalid());
        }
        for n in 0..7 {
            let date = now.date_naive() + Days::new(n);
            if !window.days.contains(&date.weekday().number_from_monday()) {
                continue;
            }
            let until = date + Days::new(u64::from(midnight));
            if let (Some(a), Some(b)) = (local_time(date, start), local_time(until, end)) {
                slots.push((a, b))
            }
        }
    }
    slots.sort();
    let mut merged: Vec<Slot> = vec![];
    for (a, b) in slots {
        if let Some(last) = merged.last_mut().filter(|last| last.1 >= a) {
            last.1 = last.1.max(b);
        } else {
            merged.push((a, b))
        }
    }
    Ok(merged)
}

fn first_gap(slots: &[Slot], busy: &[Block], earliest: Instant, length: Duration) -> Option<Slot> {
    for &(a, b) in slots {
        let mut start = a.max(earliest);
        if start + length > b {
            continue;
        }
        for block in busy {
            if block.start >= start + length {
                break;
            }
            start = start.max(block.end);
        }
        if start + length <= b {
            return Some((start, start + length));
        }
    }
    None
}

/// The live projection is rebuilt in stream order. Keep due suggestions stable
/// across refreshes and restarts so polling can never postpone a reminder.
pub fn schedule(
    now: Instant,
    settings: &Settings,
    todos: &[Todo],
    fixed: &[Block],
    previous: &[Block],
) -> io::Result<Vec<Block>> {
    let slots = windows(settings, now)?;
    let mut busy = fixed.to_vec();
    let mut pending = vec![];
    // Use elapsed time here. Rebuilding a local timestamp would be ambiguous
    // during the repeated hour on a fall-back day.
    let minute = now
        - Duration::seconds(now.second().into())
        - Duration::nanoseconds(now.nanosecond().into());
    let next = if minute < now {
        minute + Duration::minutes(1)
    } else {
        minute
    };
    for todo in todos.iter().filter(|t| t.is_open()) {
        let plan = todo.plan.as_ref();
        let earliest = plan.and_then(|p| p.earliest);
        let minutes = plan.and_then(|p| p.minutes);
        if minutes.is_some_and(|v| !(1..=1440).contains(&v)) {
            return Err(Error::other("Invalid todo duration"));
        }
        let length = Duration::minutes(minutes.unwrap_or(settings.reminder_minutes).into());
        let due = previous.iter().find(|p| {
            p.todo_id.as_ref() == Some(&todo.id)
                && p.start <= now
                && p.end - p.start == length
                && p.reminder == minutes.is_none()
                && earliest.is_none_or(|t| t <= p.start)
                && !fixed.iter().any(|b| b.overlaps(p))
        });
        if let Some(block) = due {
            let mut current = block.clone();
            current.title.clone_from(&todo.todo);
            busy.push(current)
        } else {
            pending.push((
                todo,
                earliest.unwrap_or(next).max(next),
                length,
                minutes.is_none(),
            ))
        }
    }
    busy.sort_by_key(|b| b.start);
    for (todo, earliest, length, reminder) in pending {
        if let Some((start, end)) = first_gap(&slots, &busy, earliest, length) {
            let i = busy.partition_point(|b| b.start < start);
            busy.insert(
                i,
                Block {
                    id: format!("ghost-{}", todo.id),
                    title: todo.todo.clone(),
                    start,
                    end,
                    todo_id: Some(todo.id.clone()),
                    reminder,
                },
            );
        }
    }
    Ok(busy.into_iter().filter(|b| b.todo_id.is_some()).collect())
}
