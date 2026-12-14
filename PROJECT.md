# project

A personal life manager that lives your life with you. You write a diary; the machine turns
it into todos, dones, blocks on a timeline and notes. Every part is an organ: alone it does
not accomplish a full feat, together they are one app.

Three lists live in this file: **Done** (everything accomplished in the app), **Todo**, and
**Postponed** (the hard or yet impossible todos).

_Last updated: 2026-12-14_

## Principles

- **The librarian is the automated mind.** It is the daemon, and the only thing that touches
  `~/YZ` (the old name of this folder was `~/dortyuzlu`). Every other binary and part only
  *asks* it to do things. There is no free will in the machine; the only free will is the user's.
- **One app.** The diary page is not just an input box. Diary, daily, todo, done, timeline,
  notes and librarian only work together.
- **Safety first, offline.** The information is crucial. It stays on the device and nothing
  leaves it.
- **The machine feels alive:** responsive and active, with a mascot, and it simulates a
  version of the user's life.
- **Time model:** todos are plans (future), dones are the past, diary updates are now.
- **One continuous timeline** molded into the user's life as time flows.
- **Logs are hidden**, like dotfiles, but live on the same pages as the user's own log.

---

# DONE

- Librarian daemon on `127.0.0.1:3000`, run as a systemd user service (`install.sh`)
- Serves the diary page; host check and CSRF header check on every request
- Reads and writes only inside `~/YZ` (no `..`, no symlinks out, `rules.toml` not writable over the web)
- Events from the page, from `ask-librarian`, from Rust bins (`ask()`) and from rules
- Rules in `~/YZ/rules.toml`, re-read on every event: `on` patterns (`diary:*`, `*`), `prefix`, `{rest}`, `run`, `emit`
- Chain depth limit (5) stops infinite loops
- The librarian is the sole manager of `~/YZ`; other bins use `project::librarian`
- `ask()` returns a reply (what the rule commands printed); rule commands run one by one, 30 second timeout
- Event log in `~/YZ/data/librarian/events.log`
- The librarian hands out ids (`POST /next-id`), so two programs never get the same one
- Append-only streams per program (`~/YZ/data/<name>/stream.jsonl`)
- Browser diary input; Enter saves the line to `~/YZ/data/browser/<date>/<time>.diary`
- A diary line starting with `todo ` makes a todo; the line is also kept as a diary entry (intended)
- `todo` binary: `add`, `list [all]`, `done`, `remove`; completing a task also completes the tasks in its `blocks`
- `Cargo.toml`, `install.sh`, `librarian.service`, unit tests, end-to-end run checked
- This `PROJECT.md`

---

# TODO

## URGENT
- [ ] **Check this `PROJECT.md` and remove duplicates** (the same item appears in several places, for example the library card and the "mark done" rules)

## Librarian
- [ ] Library card API: any organ asks the librarian to add and remove its own info
- [ ] Rules that mark todos done and create dones from diary text
- [ ] Rules that put todos on the timeline
- [ ] Hidden log pages shown next to the user's own log

## Diary (the browser input)
- [ ] **Interpreter:** the diary is connected to an interpreter that reads each line and decides what it is (a todo, a done, something happening now, a past event, a plan, a timed entry such as `14:00-15:30 Dentist`)
- [ ] A line that says something is done creates an accomplished record (a done), not only a mark on a todo
- [ ] Diary lines can mean now, past or plan
- [ ] The diary page shows more than an input: todos, dones, timeline, notes
- [ ] The diary is where the app's log is stored

## Todo (plans)
- [ ] Given-up and impossible todos are stored in the notes
- [ ] Todos get a time (when, how long) so they can become blocks

## Done (the past)
- [ ] A done list: the inverse of the todo list
- [ ] Dones are information about the user's life, not just marked todos
- [ ] A done created from the diary is a record with a time of its own
- [ ] Dones sit on the timeline as the past

## Daily briefing
- [ ] A short summary shown the first time the app is opened each day: what is on today, what is overdue, what to focus on. Pulled when you open the page, not pushed. _(think about it: the wording and the idea are not settled)_

## Daily
- [ ] Daily list: things that come back every day or every weekday
- [ ] A view of "today" that mixes daily items, todos and dones
- [ ] Daily items land on the timeline

## Blocks (data type)
- [ ] A block holds a todo or a done with time information (start, length, status), stored in `~/YZ/data/blocks.json` through the librarian
- [ ] Plans can hang long or finish fast; a block can stretch or move
- [ ] **Overlap rule:** blocks may overlap. When blocks overlap, one of them is chosen as the one really done
- [ ] Information blocks ("being in the house") and action blocks ("cleaned the house for 14 minutes") can overlap too, and they are not forced to be chosen between: you can be in the house and be cleaning it

## Timeline
One continuous timeline that is also the calendar: zoomed in on days it reads as an agenda,
zoomed out further it becomes a calendar. An organ: it needs todos and is not standalone.
Shown on the diary page.
- [ ] Date and time indicators
- [ ] A "now" indicator
- [ ] Blocks sit on it
- [ ] Library card: it asks the librarian to add and remove its own info
- [ ] Block information page
- [ ] A gauge for "now" that paints the user's life
- [ ] The machine can add todos to the timeline

## Trackers
- [ ] Sleep tracker
- [ ] Habit tracker: maker (start a habit) and leaver (quit one)

## Importer
The app wants everything. Importing melts it all down onto the timeline.
- [ ] Import other todo apps
- [ ] Import other notes
- [ ] Import bookmarks (browser bookmarks, a bloated YouTube watchlist)
- [ ] Imported things are listed, sorted and grouped, then put on the timeline

## Notes (the big notebook)
- [ ] A huge notebook the user fills while living; given-up and not-doable todos go here
- [ ] **Dictionary:** import any dictionary for word to meaning on the PC, with the user's own notes below each entry (candidate sources are in `notes/dict.md`)
- [ ] **Encyclopedia:** the same idea for encyclopedias
- [ ] **Questions notebook:** every page is a question of the user, answered by some research
- [ ] **Personal newspaper corner:** a place for the user's own ideas and words

## Safety
- [ ] Encryption at rest for everything in `~/YZ`
- [ ] Decide where the key lives and how it is unlocked
- [ ] Nothing leaves the device: no data sent anywhere
- [ ] Access to `~/YZ` goes through the librarian only
- [ ] **Open question:** is a network client in a loop (the localhost `ureq` client in the library, used by `ask()`) a safety hazard for our project?

## Mascot (the feeling of life)
- [ ] Shimeji mascot on the desktop that reacts to events
- [ ] The app runs a simulated version of the user's life

---

# POSTPONED

The hard or yet impossible todos, in one flat list:

- Timeline TUI (a terminal view that puts blocks on a line)
- Notifications, shown on the web page
- Systemwide fzf search
- Systemwide tags
- Onboarding: two prompts seed an ordinary-day timeline (describe a normal day, then say what you would change)
- Detailed safety controls: passphrase to key with Argon2id and per-record XChaCha20-Poly1305, key kept in memory only with an idle lock, file permissions 700/600, a per-session token for the web page, logs that never contain entry text, no passphrase recovery
- Rules check and dry-run
- "Material ready" gauge: how long the user's learning material lasts before new material is needed
- A list of what to do when there is time, and an anti-list of what is forbidden and what to do instead
- Settings page
- Arduino-based sensor input
- OS activity logs (for example htop) shown on the timeline
- A companion website for other users
- Obsidian integration
- A bucket-list module
- The shimeji taking over the cursor

Dropped for good: the per-path lock, themes, export as JSON and Markdown.

---

## How to run

```
./install.sh          # builds, installs binaries, starts the librarian service
# page: http://localhost:3000   logs: journalctl --user -u librarian -f
ask-librarian todo:add buy milk
todo list
cargo test
```
