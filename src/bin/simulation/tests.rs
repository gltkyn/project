use super::*;
use chrono::{Duration, TimeZone};
use schedule::schedule;

fn config() -> Settings {
    Settings::parse(include_str!("../../../library/simulation.toml")).unwrap()
}

fn at(day: u32, hour: u32, minute: u32) -> Instant {
    Local
        .with_ymd_and_hms(2026, 12, day, hour, minute, 0)
        .single()
        .unwrap()
}

fn task(id: &str, minutes: Option<u32>) -> Todo {
    Todo {
        id: id.into(),
        todo: "Walk".into(),
        info: String::new(),
        status: todo::OPEN.into(),
        blocks: vec![],
        plan: Some(Plan {
            minutes,
            ..Plan::default()
        }),
    }
}

fn reservation(start: Instant, end: Instant) -> Block {
    Reservation::new(1, "Work".into(), start, end, "test".into())
        .block()
        .unwrap()
}

#[test]
fn notes_are_not_commands_by_default() {
    let text="I felt tired. I should not buy milk. I should go? I should have slept. I finished nothing? I can't go. I want to.";
    assert!(interpret::interpret(text, at(20, 21, 0), &config()).is_empty());
}

#[test]
fn extract_multiple_intents_with_original_casing_and_times() {
    let now = at(20, 21, 0);
    let actions=interpret::interpret("I should really start going for walks.\nI can tidy my Room tomorrow after 16:45 for 30 minutes; TODO add buy Milk! I finished buy milk.",now,&config());
    assert_eq!(
        actions,
        vec![
            Action::Task {
                title: "start going for walks".into(),
                minutes: None,
                earliest: None
            },
            Action::Task {
                title: "tidy my Room".into(),
                minutes: Some(30),
                earliest: Some(at(21, 16, 45))
            },
            Action::Task {
                title: "buy Milk".into(),
                minutes: None,
                earliest: None
            },
            Action::Complete("buy milk".into()),
        ]
    )
}

#[test]
fn overnight_appointment_round_trips() {
    let now = at(20, 21, 0);
    let actions = interpret::interpret("Tomorrow 22:15–06:30 Sleep", now, &config());
    assert_eq!(
        actions,
        vec![Action::Busy {
            title: "Sleep".into(),
            start: at(21, 22, 15),
            end: at(22, 6, 30)
        }]
    );
    let block = reservation(at(21, 22, 15), at(22, 6, 30));
    assert_eq!(block.end, at(22, 6, 30));
}

#[test]
fn invalid_times_never_create_an_accidental_block() {
    for text in [
        "28:00-29:00 Bad",
        "20:00-20:00 Bad",
        "I need to walk for 0 minutes",
        "I should cook at 24:61",
    ] {
        assert!(matches!(
            interpret::interpret(text, at(20, 21, 0), &config()).as_slice(),
            [Action::Unclear(_)]
        ))
    }
    assert!(Settings::parse("intent=[]").is_err());
}

#[test]
fn late_note_creates_reminder_at_next_opening_and_respects_real_duration() {
    let now = at(20, 21, 0);
    let todos = [task("todo-1", None), task("todo-2", Some(30))];
    let blocks = schedule(now, &config(), &todos, &[], &[]).unwrap();
    assert_eq!(
        (blocks[0].start, blocks[0].end),
        (at(21, 16, 0), at(21, 16, 5))
    );
    assert!(blocks[0].reminder);
    assert_eq!(blocks[0].todo_id.as_deref(), Some("todo-1"));
    assert_eq!(
        (blocks[1].start, blocks[1].end),
        (at(21, 16, 5), at(21, 16, 35))
    );
    assert!(!blocks[1].reminder);
    assert_eq!(todos[0].plan.as_ref().unwrap().minutes, None);
}

#[test]
fn gaps_are_half_open_and_new_reservations_move_ghosts() {
    let now = at(20, 21, 0);
    let mut todos = [task("todo-1", Some(30)), task("todo-2", Some(15))];
    let fixed = [
        reservation(at(21, 16, 30), at(21, 17, 0)),
        reservation(at(21, 16, 45), at(21, 17, 15)),
    ];
    let before = schedule(now, &config(), &todos, &fixed, &[]).unwrap();
    assert_eq!(before[0].start, at(21, 16, 0));
    assert_eq!(before[1].start, at(21, 17, 15));
    let mut busy = fixed.to_vec();
    busy.push(reservation(at(21, 16, 0), at(21, 16, 15)));
    let after = schedule(now, &config(), &todos, &busy, &before).unwrap();
    assert_eq!(after[0].todo_id.as_deref(), Some("todo-2"));
    assert_eq!(after[0].start, at(21, 16, 15));
    assert_eq!(after[1].start, at(21, 17, 15));
    todos[0].status = todo::COMPLETED.into();
    todos[1].status = todo::DELETED.into();
    assert!(schedule(now, &config(), &todos, &busy, &after)
        .unwrap()
        .is_empty());
}

#[test]
fn refresh_and_restart_do_not_postpone_or_complete_a_due_task() {
    let todos = [task("todo-1", Some(15))];
    let slots = schedule(at(20, 15, 0), &config(), &todos, &[], &[]).unwrap();
    let disk = serde_json::to_string(&slots).unwrap();
    let reloaded = decode(&disk).unwrap();
    let later = schedule(at(20, 18, 0), &config(), &todos, &[], &reloaded).unwrap();
    assert_eq!(slots, later);
    assert!(todos[0].is_open());
    let mut delayed = todos.clone();
    delayed[0].plan.as_mut().unwrap().earliest = Some(at(21, 0, 0));
    assert_eq!(
        schedule(at(20, 18, 0), &config(), &delayed, &[], &later).unwrap()[0].start,
        at(21, 16, 0)
    );
}

#[test]
fn horizon_and_valid_weekdays() {
    let now = at(20, 15, 0);
    let todos = [task("todo-1", Some(30))];
    let busy: Vec<_> = (20..27)
        .map(|d| reservation(at(d, 15, 0), at(d, 22, 0)))
        .collect();
    assert!(schedule(now, &config(), &todos, &busy, &[])
        .unwrap()
        .is_empty());
    assert!(todos[0].is_open());
    let c=Settings::parse("intent=[]\ncomplete=[]\nreminder_minutes=5\n[[windows]]\ndays=[1]\nstart='09:00'\nend='10:00'").unwrap();
    assert_eq!(
        schedule(now, &c, &todos, &[], &[]).unwrap()[0].start,
        at(21, 9, 0)
    );
}

#[test]
fn minute_rounding_does_not_allocate_past_time() {
    let now = at(20, 16, 0) + Duration::seconds(30);
    let slots = schedule(now, &config(), &[task("a", None)], &[], &[]).unwrap();
    assert_eq!(slots[0].start, at(20, 16, 1));
}

#[test]
fn spring_forward_and_fall_back_are_not_assigned_silently() {
    // Run with TZ=America/New_York too, so both transitions are exercised.
    if std::env::var("TZ").as_deref() != Ok("America/New_York") {
        return;
    }
    for line in ["2026-03-08 02:15-03:30 Gap", "2026-11-01 01:30-02:15 Fold"] {
        assert!(matches!(
            interpret::interpret(line, at(20, 21, 0), &config()).as_slice(),
            [Action::Unclear(_)]
        ));
    }
}

#[test]
fn periods_and_observations() {
    let actions=interpret::interpret("I can see the sky. I should rest if I can. I want to feel happy. I cleaned my room. Todo check example.org tomorrow.",at(20,21,0),&config());
    assert_eq!(
        actions,
        vec![
            Action::Report("clean my room".into()),
            Action::Task {
                title: "check example.org".into(),
                minutes: None,
                earliest: Some(at(21, 0, 0))
            }
        ]
    );
}
