# project

A personal life manager that lives your life with you. You write a diary; the machine turns
it into todos, dones, blocks on a timeline and notes. Every part is an organ: alone it does
not accomplish a full feat, together they are one app.

One big checklist below: `[x]` is done, `[ ]` is not. Hard or yet impossible items live under **Postponed** at the bottom.

**Tags on the build todos** (the todos used to build the app; same idea as the tags of the todos inside the app). Open todos end with tags, done items carry none. Find a group with `grep '#easy' PROJECT.md`.
- `#easy` easily done
- `#daily-work` needs daily work
- `#resurfaces` comes back every day (none yet)
- `#secondary` can wait

_Last updated: 2026-12-15_

## Principles

- **The librarian owns storage and operations.** It is the daemon and the only component
  that reads or writes the project's `library/` directory. Other modules ask it to perform
  operations; they do not manage stored files themselves. The user retains control and
  authorizes actions.
- **One app.** The diary page is not just an input box. Diary, daily, todo, done, timeline,
  notes and librarian only work together.
- **Safety first, offline.** The information is crucial. It stays on the device and nothing
  leaves it.
- **The software is a tool, not a person.** It processes information and may suggest
  actions, but it does not simulate a human, speak as a persona, or write on the user's behalf.
- **Time model:** todos are plans (future), dones are the past, diary updates are now.
- **One continuous timeline** molded into the user's life as time flows.
- **Logs are hidden**, like dotfiles, but live on the same pages as the user's own log.

---

## Architecture: modules and the librarian

The application is made of modules that work with the librarian. Each module has
its own data type and a collection (list) of records of that type. Each module has
operations for reaching and working with its records, such as add, remove
(rm), list, delete and info. These operations are part of the module's interface;
they do not give the module independent ownership of the stored files.

The librarian has authority above the modules and is the central owner of data,
storage and the functions that operate on it. It holds the files and lists (the
library's shelves), and provides the ways to read, write, organize, tag and
retrieve records. Modules ask the librarian for the data and operations they need;
they do not independently manage the library files.

The librarian also holds the conversion functions between data types. For
example, adding time information to a todo can turn it into a block. The
conversion is performed through the librarian's functions, rather than by a
module independently changing or copying stored data.

Tags and organization are also librarian-managed functions. The librarian can
place records on shelves using tags and determine which module (organ) needs
which records. The book-and-shelf language is an analogy for this organization,
not a human-like persona.

### Module descriptions, librarian coordination and rules

Modules are different from one another. Each has its own job, data, inputs,
outputs and functions; they are not interchangeable and do not all perform the
same operations. The descriptions of every module—including its identity and
the information about its particular inputs and outputs—are kept in the
`library/`. The librarian reads and uses those descriptions to understand how
to work with each module. This shared description lets one librarian coordinate
many different modules without pretending that the modules themselves are alike.

The librarian is the coordinator and initiator of module work. Modules do not
need to initiate requests to the librarian. When information is processed by
the librarian, it also determines and pushes the required requests to the
appropriate modules, using the module descriptions and rules. A module performs
the work it is responsible for and returns the result through its defined
output.

The rules file is a user-configurable configuration file. It describes the
workflow and the detailed behavior of the system: which event or action is being
handled, which operation is required (such as `add` or `rm`), which module
and data/file type are involved, what information must be obtained, and where
the result should go. The user can change the rules file to change how these
parts are connected and how the overall system behaves, without rewriting the
underlying module code for every workflow. TOML and JSON are both possible
formats; the final format and configuration structure are not yet settled.
The current implementation uses `library/rules.toml`.

For example, when the user enters a line in the browser diary and presses
Enter, the browser sends the input to the librarian. The librarian reads the
rules for that action. If the rules require date and time information, the
librarian calls the clock module (`clock.rs`) and receives the date and time
through its defined output. It then continues through the rules, which specify
that the input must be appended to
`library/browser/<date>/<time>.diary`. The librarian performs that operation.
The browser supplies the input; the librarian interprets the configured
workflow, obtains required information, coordinates module calls and handles
storage.

The coder (the user) teaches the system by writing its code. The written
descriptions and pseudocode in this document establish the intended design
before that code is written. AI assistance must follow this specification and
must not silently invent missing module behavior or connections.

This describes the intended architecture; individual module descriptions,
functions and rule capabilities may still need to be implemented.

### Interpretation rules prototype

A separate rules-engine prototype explores how the system can interpret information
before deciding which module operations are needed. It is distinct from the
librarian's existing event-triggered command rules in `library/rules.toml`.

The prototype accepts an input entry and a set of hand-written rules. It divides
the entry into sentences, normalizes their words, and checks them against rule
patterns. Some rules derive meanings (facts) from literal words or phrases.
Derived meanings can be used by other rules, so the engine repeatedly applies
meaning-producing rules until no new facts are found. This is a forward-chaining
process.

After deriving the available facts, the prototype evaluates suggestion rules.
Suggestions can contain placeholders such as `{place}`; these are filled using
the words associated with the corresponding derived meaning. Multiple matching
values can produce multiple suggestions. Repeated suggestions are deduplicated.

The prototype therefore separates three things:
- Literal words found in the input.
- Meanings/facts derived from those words by rules.
- Suggestions produced from the resulting facts.

The prototype is currently a pure transformation: it receives rules and text
and returns suggestions. It does not read or write files, dispatch module
operations, or itself authorize actions.

Its relationship to the librarian's configurable workflows remains to be
designed. In particular, the system must distinguish interpretation rules
(which derive facts and possible suggestions) from action/dispatch rules
(which specify which module operation to call, with what arguments, and where
its result goes). Whether these are separate rule files, separate sections, or
stages in one configuration is undecided.

### Event history prototype

The event log is an append-only historical record. New events are appended;
previous event records are not edited in place. Each event receives its own
sequential event ID, a timestamp, and a versioned JSON payload. Event IDs are
independent of the IDs assigned to records such as todos and messages.

At initialization, the event-log prototype scans the existing event log and
the counter file to determine the next event ID, avoiding reuse of IDs after a
restart. Each new payload receives an event-version field if it does not
already contain one. The prototype also scans event payloads for the largest
todo and message IDs, which can help recover record counters.

The event history is intended to support auditing and post-mortem debugging.
It is also identified as a possible source for future processing cursors and
undo/recovery facilities. These uses are goals, not fully specified behavior:
the cursor format and ownership, replay rules, undo semantics, retention,
concurrent access, and behavior when a write fails still need decisions.

The event log records occurrences; it does not interpret their meaning or
decide which module should act. Interpretation and coordination are separate
responsibilities.

### Relationship between interpretation, coordination, and event history

The intended responsibilities are distinct:
- The interpretation stage derives facts and may produce suggestions from
  incoming information.
- The librarian coordinates work. It uses the module descriptions and
  configured workflows to decide which module operations are required, sends
  requests, receives results, and handles storage.
- The event log preserves a history of events and results so that the system
  can inspect what happened later.

The complete flow connecting these responsibilities has not yet been fixed.
The design must specify which inputs create events, whether interpretation
runs before or after an event is recorded, how a suggestion becomes a
module-operation request, how user authorization is represented, how module
results are recorded, and how repeated or failed processing is handled. These
questions must be resolved in the whole-system pseudocode rather than assumed.

### Module operation contracts still to define

Each module description in the library must eventually specify, in a consistent
and machine-readable way:
- The module's identity and purpose.
- The operations it exposes.
- The input fields and types required by each operation.
- The output fields and types returned by each operation.
- How success, failure, and invalid input are represented.
- Which information the librarian supplies, and which information the module
  returns.

The exact description format and operation schema are not yet decided. The
librarian remains responsible for dispatch and storage; a module performs only
the work defined by its own contract.

### Timeline module

The timeline is a monitor. To display a day, it asks the librarian for that day's
blocks. The librarian retrieves the relevant records from the project's
`library/` directory and returns them. The timeline exposes the blocks on screen.
It does not independently search library files, manage block storage, or perform
data conversions.

### Initial scheduling example: zero-inertia todos and ghost time

One of the first behaviors to build toward is a rule that pushes todos with
`0` inertia onto the timeline using a **ghost time**. A ghost time is a
proposed time placement for a todo; it is not a time the user has explicitly
pinned or confirmed.

For example:

- The user has a todo: `Make a pie`.
- Its metadata says it takes `30 minutes` and should be done `at home`.
- The timeline has a free one-hour gap tomorrow, from `8` to `9` in the
  afternoon, at a time and place compatible with the todo.
- As part of its regular processing, the librarian runs the code and rules
  responsible for recognising available time gaps and todos with duration
  information.
- The librarian finds the pie todo, determines that it fits the available gap,
  and places it on the timeline with a ghost time.
- When that time arrives, the user is notified. The user does the task, and it
  is marked/recorded as completed.

This example describes a behavior the system should eventually support. It
does not mean the entire scheduling intelligence must be implemented first.
The initial goal is to build the facilities that make such behavior possible:
modules with their distinct inputs and outputs, metadata, timeline data,
configurable rules, and librarian coordination. More sophisticated functions
and behaviors can then be built on top of those foundations.

## Design and implementation order

This project must be designed as a complete, interconnected system before its
implementation is undertaken. It is not to be approached as a collection of
ordinary, independent apps (for example, building a todo app or calendar first
and trying to connect everything afterward). Its modules, data types, rules,
programs and interfaces depend on one another. Designing those relationships
first is necessary to avoid invented assumptions, incompatible interfaces and
structural rewrites.

The work proceeds in this order:

1. **Complete the project description in this file.** Describe the whole system:
   every program and module, its purpose and responsibilities, the data it
   handles, what it owns or does not own, its functions, and its relationships
   with the other parts. Describe the librarian's authority, module structure,
   rules, storage, conversions, and the user-facing parts. Make the intended
   behavior and boundaries explicit.
2. **Write whole-system pseudocode.** Map the programs, modules, functions,
   rules, interfaces, dependencies and data flows. Show how an action travels
   through the system, which component calls which function, what information
   is passed and returned, and where data is stored or retrieved. The pseudocode
   must expose and resolve the connections between components, not merely
   describe each component in isolation.
3. **Implement the code as one coordinated system.** Once the project description
   and pseudocode are sufficiently complete and their interfaces and data flows
   agree, write the implementation according to that design. The code should
   be developed against the shared architecture, not improvised independently
   module by module.

Do not begin full implementation while the whole-system description and
pseudocode are still incomplete. During the design phase, discussion and
documentation are the work: clarify uncertainties, record decisions here, and
keep unresolved questions visible rather than silently guessing.

This design-first process is especially important because the project is a
novel and complex system for AI-assisted development. The written specification
and pseudocode are the common source of truth that an AI model can understand
and use consistently across the entire codebase.

## Librarian
- [ ] Implement the clock module in `src/clock.rs`; provide the date/time output used by librarian rules #daily-work
- [x] Librarian daemon on `127.0.0.1:3000`, run as a systemd user service (`install.sh`)
- [x] Serves the diary page; host check and CSRF header check on every request
- [x] Reads and writes only inside `library/` (no `..`, no symlinks out, `rules.toml` not writable over the web)
- [x] Events from the page, from `ask-librarian`, from Rust bins (`ask()`) and from rules
- [x] Rules in `library/rules.toml`, re-read on every event: `on` patterns (`diary:*`, `*`), `prefix`, `{rest}`, `run`, `emit`
- [x] Chain depth limit (5) stops infinite loops
- [x] The librarian is the sole manager of `library/`; other bins use `project::librarian`
- [x] `ask()` returns a reply (what the rule commands printed); rule commands run one by one, 30 second timeout
- [x] Event log in `library/data/librarian/events.log`
- [x] The librarian hands out ids (`POST /next-id`), so two programs never get the same one
- [x] Append-only streams per program (`library/data/<name>/stream.jsonl`)
- [ ] Library card API: any organ asks the librarian to add and remove its own info #daily-work
- [ ] Rules that mark todos done and create dones from diary text #daily-work
- [ ] Rules that put todos on the timeline #daily-work
- [ ] Hidden log pages shown next to the user's own log #secondary

## Diary (the browser input)
- [x] Browser diary input; Enter saves the line to `library/data/browser/<date>/<time>.diary`
- [x] A diary line starting with `todo ` makes a todo; the line is also kept as a diary entry (intended)
- [ ] **Interpreter:** the diary is connected to an interpreter that reads each line and decides what it is (a todo, a done, something happening now, a past event, a plan, a timed entry such as `14:00-15:30 Dentist`) #daily-work
- [ ] A line that says something is done creates an accomplished record (a done), not only a mark on a todo #daily-work
- [ ] Diary lines can mean now, past or plan #daily-work
- [ ] The diary page shows more than an input: todos, dones, timeline, notes #daily-work
- [ ] The diary is where the app's log is stored #secondary

## Todo (plans)
- [x] `todo` binary: `add`, `list [all]`, `done`, `remove`; completing a task also completes the tasks in its `blocks`
- [ ] Given-up and impossible todos are stored in the notes #easy
- [ ] Todos get a time (when, how long) so they can become blocks #daily-work
- [ ] **Todo tree:** todos form a tree that branches out; a todo may need another todo to be done first, so each one depends on its parent. Shown as a tree in the app #daily-work
- [ ] **In line:** a todo can wait in line until the todo it depends on is done #daily-work
- [ ] **Pinned:** the user can pin a todo to a time on the timeline #easy
- [ ] **Suggested:** the system can suggest a todo to be done (the user decides) #secondary
- [ ] **Given up:** a todo can be marked "given up" (it then goes to the notes) #easy
- [ ] **Tags:** todos have tags (instead of a status enum; for example: waiting, pinned, suggested, given up). Tags are managed by the librarian and can be given to any item, not only todos. The librarian uses them like a real librarian: items are the "books", the tags place them on "shelves", and the librarian knows who needs to "read" each one (which organ gets it). Only an analogy, but the librarian really acts this way #daily-work

## Done (the past)
- [ ] A done list: the inverse of the todo list #easy #serotonin
- [ ] Dones are information about the user's life, not just marked todos #daily-work
- [ ] A done created from the diary is a record with a time of its own #daily-work
- [ ] Dones sit on the timeline as the past #daily-work

## Daily briefing
- [ ] A short summary shown the first time the app is opened each day: what is on today, what is overdue, what to focus on. Pulled when you open the page, not pushed. _(think about it: the wording and the idea are not settled)_ #secondary

## Daily
- [ ] Daily list: things that come back every day or every weekday #daily-work
- [ ] A view of "today" that mixes daily items, todos and dones #daily-work
- [ ] Daily items land on the timeline #daily-work

## Blocks (data type)
A block is a time-occupying record represented as a rectangle on the timeline. It has a time interval
(start and end, or start and duration) and its own information. A block does not have to originate
from a todo or a done: an independent event such as sleeping from 21:00 to 06:00 is a block too.
Blocks are the same general kind of record as todos, dones and dailies. A block may be related to
one of those records, but that relationship is not a requirement for a block to exist.

- [ ] Store and retrieve blocks through the librarian in `library/data/blocks.json` #daily-work
- [ ] Define the block fields and how blocks relate, when applicable, to todos, dones and dailies #daily-work
- [ ] Plans can hang long or finish fast; a block can stretch or move #secondary
- [ ] **Overlap rule:** blocks may overlap. When blocks overlap, one of them is chosen as the one really done #daily-work
- [ ] Information blocks ("being in the house") and action blocks ("cleaned the house for 14 minutes") can overlap too, and they are not forced to be chosen between: you can be in the house and be cleaning it #secondary

## Timeline
**Current development focus: timeline.** Work on this part as one focused subsystem
before moving on to other parts of the larger project.

One continuous timeline that is also the calendar: zoomed in on days it reads as an agenda,
zoomed out further it becomes a calendar. It is an organ of the application, not a standalone
data manager. It is shown on the diary page.

The timeline asks the librarian for the blocks belonging to a particular day. The librarian
retrieves those blocks from its storage and returns them; the timeline displays them. The
timeline does not read library files, own block storage, or convert other records into blocks.
Those data and storage operations belong to the librarian.

- [ ] Date and time indicators #easy
- [ ] A "now" indicator #easy #serotonin
- [ ] Display the day's blocks returned by the librarian #daily-work
- [ ] Block information page #secondary
- [ ] A gauge for "now" that paints the user's life #secondary

## How to run

```
./install.sh          # builds, installs binaries, starts the librarian service
# page: http://localhost:3000   logs: journalctl --user -u librarian -f
ask-librarian todo:add buy milk
todo list
cargo test
```

---

# POSTPONED

The hard or yet impossible todos, grouped like the project above.

## Safety
- [x] Nothing leaves the device: no data sent anywhere
- [ ] Encryption at rest for everything in `library/` #daily-work
- [ ] Decide where the key lives and how it is unlocked #daily-work
- [ ] Access to `library/` goes through the librarian only #easy
- [ ] **Search:** is a network client in a loop (the localhost `ureq` client in the library, used by `ask()`) a safety hazard for our project? #easy
- [ ] Detailed safety controls: passphrase to key with Argon2id and per-record XChaCha20-Poly1305, key kept in memory only with an idle lock, file permissions 700/600, a per-session token for the web page, logs that never contain entry text, no passphrase recovery

## Notes (the big notebook)
- [ ] A huge notebook the user fills while living; given-up and not-doable todos go here #daily-work
- [ ] **Dictionary:** import any dictionary for word to meaning on the PC, with the user's own notes below each entry (candidate sources are in `notes/dict.md`) #secondary
- [ ] **Encyclopedia:** the same idea for encyclopedias #secondary
- [ ] **Questions notebook:** every page is a question of the user, answered by some research #secondary
- [ ] **Writing corner:** a dedicated place for the user to write their own ideas, thoughts and words #secondary

## Importer
The app wants everything. Importing melts it all down onto the timeline.
- [ ] Import other todo apps #secondary
- [ ] Import other notes #secondary
- [ ] Import bookmarks (browser bookmarks, a bloated YouTube watchlist) #secondary
- [ ] Imported things are listed, sorted and grouped, then put on the timeline #secondary

## Trackers
- [ ] Sleep tracker #secondary
- [ ] Habit tracker: maker (start a habit) and leaver (quit one) #secondary
- [ ] "Material ready" gauge: how long the user's learning material lasts before new material is needed
- [ ] A list of what to do when there is time, and an anti-list of what is forbidden and what to do instead
- [ ] A bucket-list module

## Mascot (the feeling of life)
- [ ] Shimeji mascot on the desktop that reacts to events #secondary
- [ ] The app runs a simulated version of the user's life #secondary
- [ ] The shimeji taking over the cursor

## Timeline
- [ ] Timeline TUI (a terminal view that puts blocks on a line)
- [ ] OS activity logs (for example htop) shown on the timeline
- [ ] Onboarding: two prompts seed an ordinary-day timeline (describe a normal day, then say what you would change)

## Librarian
- [ ] Systemwide tags
- [ ] Rules check and dry-run

## Interface and outside
- [ ] Open tickets #secondary
- [ ] Notifications, shown on the web page
- [ ] Systemwide fzf search
- [ ] Settings page
- [ ] Arduino-based sensor input
- [ ] A companion website for other users
- [ ] Obsidian integration

Dropped for good: the per-path lock, themes, export as JSON and Markdown.
