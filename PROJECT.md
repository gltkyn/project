# PROJECT

One app that lives your life with you. You write a diary; the machine turns it into
todos, dones, blocks on a timeline, notes and notifications. Every part is an organ:
alone it does not accomplish a full feat, together they are one app.

Legend: `[x]` done · `[ ]` to do · *(parked)* not now · *(idea)* not decided

_Last updated: 2026-12-14 (evening)_

---

## 1. Principles

- **Librarian is the automated mind.** It is the only thing that touches `~/YZ`.
  Every other binary and part only *asks* it to do things. There is no free will in the
  machine; the only free will is the user's.
- **One app.** The diary page is not just an input box. Diary, daily, todo, done,
  timeline, notes and librarian only work together.
- **The machine feels alive:** responsive, active, with a mascot, and it simulates a
  version of the user's life.
- **Time model:** todos are plans (future), dones are the past, diary updates are now.
- **One continuous timeline** molded into the user's life as time flows.
- **Safety first.** The information handled here is crucial, so it is protected (see section 12).
- **Logs are hidden**, like dotfiles, but live on the same pages as the user's own log.

---

## 2. Librarian (the daemon)

Done
- [x] Local daemon on `127.0.0.1:3000`, runs as a systemd user service (`install.sh`)
- [x] Serves the diary page; host check and CSRF header check on every request
- [x] Reads and writes only inside `~/YZ` (no `..`, no symlinks out, `rules.toml` not writable over the web)
- [x] Events from the page, from `ask-librarian`, from Rust bins (`ask()`) and from rules
- [x] Rules in `~/YZ/rules.toml`, re-read on every event, with `on` patterns (`diary:*`, `*`), `prefix`, `{rest}`, `run`, `emit`
- [x] Chain depth limit (5) stops infinite loops
- [x] Librarian is the sole manager of `~/YZ`; other bins use `project::librarian`
- [x] `ask()` returns a reply (what the rule commands printed)
- [x] Rule commands run one by one, 30 second timeout
- [x] Event log: `~/YZ/data/librarian/events.log`
- [x] Librarian hands out ids (`POST /next-id`), so two programs never get the same one
- [x] Append-only streams per program (`~/YZ/data/<name>/stream.jsonl`)
- [x] `Cargo.toml`, `install.sh`, `librarian.service`, unit tests

To do
- [ ] Shared "library card" API: any organ can ask the librarian to add and remove its own info
- [ ] Rules that mark todos done and create dones from diary text (see Diary)
- [ ] Rules that put todos on the timeline automatically (see Timeline)
- [ ] Hidden log pages shown next to the user's own log
- [ ] Rules check and dry-run *(parked)*

---

## 3. Diary (the browser input)

Done
- [x] Browser input; Enter saves the line to `~/YZ/data/browser/<date>/<time>.diary`
- [x] Starting a line with `todo ` makes a todo
- [x] The line is also kept as a normal diary entry (intended behaviour)

To do
- [ ] **Interpreter:** the diary is connected to an interpreter that reads each line and decides what it is (a todo, a done, something happening now, a past event, a plan, a timed entry such as `14:00-15:30 Dentist`)
- [ ] A line that says something is done creates an accomplished record (a done), not only a mark on a todo
- [ ] Diary lines can mean now, past or plan
- [ ] Diary page shows more than an input: todos, dones, timeline, notes
- [ ] The diary page is where the hidden logs live too

---

## 4. Todo (plans)

Done
- [x] `todo` binary: `add`, `list [all]`, `done`, `remove`
- [x] Stored through the librarian as an append-only stream (newest snapshot per id wins)
- [x] Ids like `todo-7`, assigned by the librarian
- [x] Completing a task also completes the open tasks in its `blocks`
- [x] Removing a task only marks it Deleted

To do
- [ ] Given-up and impossible todos are stored in the notes (see Notes)
- [ ] Todos get a time (when, how long) so they can become blocks

---

## 5. Done (the past)

To do
- [ ] A done list: the inverse of the todo list
- [ ] Dones are information about the user's life, not just marked todos
- [ ] A done created from the diary is a record with a time of its own
- [ ] Dones sit on the timeline as the past

---

## 6. Daily

To do
- [ ] Daily list: things that come back every day or every weekday
- [ ] A view of "today" that mixes daily items, todos and dones
- [ ] Daily items land on the timeline

---

## 7. Blocks (data type)

To do
- [ ] A block holds a todo or a done together with time information (start, length, status)
- [ ] Stored in `~/YZ/data/blocks.json`, through the librarian
- [ ] Plans can hang long or finish fast; a block can stretch or move
- [ ] Todos and dones both become blocks

---

## 8. Timeline

One continuous timeline that is also the calendar: zoomed in on days it reads as an agenda,
zoomed out further it becomes a calendar. It is an organ: it needs todos to work and is not
standalone. Shown on the diary page.

To do
- [ ] Date and time indicators
- [ ] A "now" indicator
- [ ] Blocks sit on it, in `~/YZ/data/blocks.json`, through the librarian
- [ ] Library card: it asks the librarian to add and remove its own info
- [ ] Block information page
- [ ] One continuous timeline, not separate views
- [ ] A gauge for "now" that paints the user's life
- [ ] The machine can add todos to the timeline

---

## 9. Trackers

To do
- [ ] Sleep tracker
- [ ] Habit tracker: maker (start a habit) and leaver (quit one)

---

## 10. Importer

The app wants everything. Importing melts it all down onto the timeline.

To do
- [ ] Import other todo apps
- [ ] Import other notes
- [ ] Import bookmarks (browser bookmarks, a bloated YouTube watchlist)
- [ ] Imported things are listed, sorted and grouped, then put on the timeline

---

## 11. Notes (the big notebook)

To do
- [ ] A huge notebook the user fills while living
- [ ] Given-up and not-doable todos go here
- [ ] **Dictionary:** import any dictionary for word to meaning on the PC, with the user's own notes below each entry
- [ ] **Encyclopedia:** the same idea for encyclopedias
- [ ] **Questions notebook:** every page is a question of the user, answered by some research
- [ ] **Personal newspaper corner:** a place for the user's own ideas and words

---

## 12. Safety

To do
- [ ] Encryption at rest for everything in `~/YZ` (needed: the information is crucial)
- [ ] Decide where the key lives and how it is unlocked
- [ ] Keep access going through the librarian only, with the existing local-only checks

---

## 13. Notifications

To do
- [ ] Notifications for plans, blocks starting and things going stale

---

## 14. Mascot (the feeling of life)

To do
- [ ] Shimeji mascot on the desktop
- [ ] It reacts to events, so the machine feels responsive and active
- [ ] The app runs a simulated version of the user's life

---

## 15. Postponed

Everything not being done now, in one flat list:

- Timeline TUI (a terminal view that puts blocks on a line; maybe later)
- Rules check and dry-run
- "Material ready" gauge: how long the user's learning material lasts before new material is needed
- A list of what to do when there is time, and an anti-list of what is forbidden and what to do instead
- Settings page

Dropped: per-path lock (the librarian as sole writer makes it unnecessary), themes.

---

## 16. How to run

```
./install.sh          # builds, installs binaries, starts the librarian service
# page: http://localhost:3000   logs: journalctl --user -u librarian -f
ask-librarian todo:add buy milk
todo list
cargo test
```
