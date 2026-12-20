# Diary, todos and the timeline

Write in the diary at [localhost:3000](http://localhost:3000). Enter saves an entry.
Shift + Enter adds another line. A single entry can contain several sentences.
The Librarian keeps the original writing, including ordinary observations.

| Write | Result |
| --- | --- |
| I feel tired. | Diary only. |
| I should go for a walk. | An open todo and a reminder at the first opening. |
| I should go for a walk for 30 minutes. | The same open todo gets a 30-minute suggestion. |
| I can tidy my room tomorrow after 17:15 for 20 minutes. | A suggestion starting no earlier than tomorrow at 17:15. |
| Tomorrow 16:00–16:45 Dentist | A fixed appointment. Conflicting suggestions move. |
| 22:00-06:00 Sleep | An appointment from today into tomorrow. |
| I went for a walk. | Completes the matching open task and frees its slot. |
| Done: tidy my room | Completes by exact title. An ID such as `done todo-2` works too. |

## How a late note becomes a reminder

The checked-in example allows scheduling every day from **16:00 to 21:00**.
Write the walk note at 21:00 and its first possible reminder is tomorrow at
16:00. Add the dentist appointment and the reminder moves to 16:45. Give the
walk 30 minutes and the timeline shows 16:45–17:15.

The planner works in local time, in order of first task creation, across today
and the next six calendar days. A suggestion can move when a slot opens up.
Explicit appointments stay fixed and can overlap each other. To make a fixed
appointment, use a time range. For tasks, both `at HH:MM` and `after HH:MM`
set the earliest possible start. A date can be `today`, `tomorrow` or
`YYYY-MM-DD`. Put date/time/duration after the task title. Put the date
before a fixed appointment. Use whole minutes or hours.

An unknown duration reserves only a reminder window (initially five minutes).
Use **Set** to supply minutes. If no slot fits, the task stays open. The
Librarian checks again when data changes and every minute while running.
Elapsed time never completes a task. Due suggestions stay visible until
you act on them. **Tomorrow** postpones a due suggestion.

Keep the page open for in-page reminders. **Enable desktop reminders** asks
the browser for permission to show task titles. This is optional and depends
on browser support. The page polls every 15 seconds and again when it becomes
visible. Background tabs can be throttled. If the computer or page was closed,
review the due section when you return.

## Personal settings

Edit [library/simulation.toml](library/simulation.toml) locally. The next update
loads it. Add weekday windows or change the sample hours to match your routine.
There is no automatic inference of work, travel, location or sleep patterns.
Only available windows and written reservations determine whether a gap is free.

The interpreter recognizes configurable English sentence prefixes. It does
not interpret arbitrary prose. Use a separate sentence or line for each action.
The longest prefix wins. `todo` and `todo add` are explicit commands.
The exclusion lists suppress common negatives and observations. The
`finished` table maps past-tense phrases to exact task titles. An ambiguous
completion leaves tasks alone. Repeating an open title with different spacing
or capitalization links to the same task. Give separate occurrences different
titles. Check the task list and use **Remove** for an unintended suggestion.

The old sample `todo ` rule is handled internally to prevent a second task.
Custom commands in `library/rules.toml` still run. Check custom commands
that also add todos. Existing diary files are left alone. Existing open
terminal todos participate in planning.

## Run and inspect

From the checkout, run `./install.sh` for the existing Linux user service or
`cargo run --locked --bin librarian` for a foreground session. Run one instance.
To try it without touching existing records, use a separate library.

```sh
cargo build --locked
export PATH="$PWD/target/debug:$PATH"
export LIBRARIAN_LIBRARY="$(mktemp -d)"
cp library/simulation.toml library/rules.toml "$LIBRARIAN_LIBRARY/"
librarian
```

The browser and CLI use the same daemon. Inspect `GET /timeline` for the local
time, open tasks, fixed appointments and suggestions. The page sends
`POST /add` or `POST /event/diary:add`. The CLI can also send these events.

```sh
ask-librarian diary:add "I should go for a walk tomorrow."
todo list
ask-librarian todo:minutes todo-1 30
ask-librarian todo:later todo-1
todo done 1
```

### Records under the library root

- `data/browser/<date>/<HH-MM>.diary` keeps the original entries.
- `data/todo/stream.jsonl` keeps task snapshots. Optional `plan` metadata links
  to a diary file, byte offset and action index. The original `blocks` field
  still refers to other tasks that complete together.
- `data/blocks.json` keeps fixed reservations in the existing one-object-per-line
  format. The projected timeline in `data/librarian/timeline.json` contains
  movable suggestions, each linked by `todo_id`.
- `data/librarian/pending.json` holds diary entries during processing. If
  settings are invalid, the page reports pending sync. Fix the settings and
  refresh. The daemon retries on startup and on subsequent updates. The inbox
  covers built-in diary processing. External rule commands are separate.

The repository already tracks some runtime files. Git ignores new records
under `library/data/` but changes to tracked files can still be committed.
For private use, set `LIBRARIAN_LIBRARY` to a directory outside the checkout
when starting the daemon. The installer sets its own path in the user service.

### Verification

```sh
cargo test --locked
TZ=America/New_York cargo test --locked
cargo build --locked
python3 tests/diary_sync.py -v
```

The Python integration tests need port 3000 free. They start real daemons in
temporary libraries, including a restart with a pending inbox.
