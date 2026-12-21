# Project map

## Mobile implementation

The [mobile directory](mobile/CATALOGUE.md) maps Diary, Todo, Done and Blocks to their stored lists, named functions and event routes. [Protocols](docs/protocols.mjs) connect the operations. Each record can carry independent tags. The Librarian builds the tag list from live records. Tag-based automatic routing remains open.

**Mobile flow** · Diary → Todo → Block → Timeline. Each clear commitment creates a Todo bullet linked to its entry and clause. Separate actions under one intention become sibling bullets in writing order. Each can be completed and scheduled independently. A block gives that bullet a start and end. The Timeline is a view of the blocks. A stated interval gets a plan. A duration can yield a movable ghost in a free interval. Without enough time information or room, the Todo remains visible. The Diary and Todo both link to the displayed time, and the block leads back to the original words.

The complete map of the system. This is the commander's room: use it to see the whole project, its organs, responsibilities, data paths and relationships. The detailed branches below preserve the full specification, examples, requirements, implementation notes, postponed ideas and unresolved decisions.

**Three production layers**
1. **This map:** what exists, what each part does, and how the whole system fits together.
2. **[PSEUDOCODE.md](PSEUDOCODE.md):** the exact execution plan, step by step.
3. **Rust code:** the implementation of that plan.

When pseudocode exposes a missing component or relationship, return here and update the map first. Then update the pseudocode. Do not use implementation code to discover the architecture by repeatedly writing and deleting it.

**Status:** built = implemented; partial = some implementation exists; idea = designed or proposed but not implemented; postponed = intentionally deferred. A status describes implementation, not whether the design branch is complete.

**Code halo:** <mark>🟢 CODED</mark> marks a component or operation that has a concrete implementation in the current repository. It does not mean the whole planned organ is complete. The current launch path is `./install.sh`; the source/build/runtime was not executed as part of this map edit, so the halo means *implemented in source and wired into the launch path*, not independently runtime-tested.

## System map

### Browser diary (built) <mark>🟢 CODED</mark>

**Functions:** `on_enter(line)`

```text
DIARY_INPUT(text):
  preserve user-written line
  SUBMIT("browser", "diary:add", text)
```

**Connects to:** LIBRARIAN (brain) — submits diary input.

### Terminal (built) <mark>🟢 CODED</mark>

**Functions:** `ask-librarian`, `todo add`, `todo list`, `todo done`, `todo remove`

```text
input adapter only.
owns no data.
SUBMIT("terminal", event, input)
```

**Connects to:** LIBRARIAN (brain) — submits commands.

### Mobile app (iOS web app, partial)

The offline [Daybook app](mobile/README.md) has its own local Librarian and IndexedDB book. Its [protocols](docs/protocols.mjs) coordinate the four views. See the [mobile architecture](mobile/ARCHITECTURE.md) for the implemented boundaries. The Linux prototype and wider design follow below.

### LIBRARIAN (brain) (partial) <mark>🟢 CODED CORE</mark>

**Implemented functions:** HTTP event submission/dispatch, per-stream `next_id`, command execution, rule loading, built-in Diary write, library read/write endpoints, host/CSRF guards. `worker()` here is currently synchronous request-time dispatch, not the planned persistent FIFO queue. `recover()`, `convert()` and `tag()` are not implemented as the complete planned operations.

```text
SUBMIT(source, name, input):
  validate input
  id = NEXT_UNIVERSAL_ID()
  append event to machine-written Diary history
  enqueue event

worker loop:
  take oldest PENDING event
  process one configured step at a time:
    interpret | call organ | perform Librarian operation
    missing required information -> ask user and pause at saved cursor
    failure -> record report and stop or follow configured failure path
    success -> store result and advance cursor
  resume only when a later answer event arrives

one FIFO lane, one step at a time.
only the Librarian coordinates and decides.
a configured rule may contain many sequential steps.
```

**Connects to:** Interpreter (facts and suggestions); Todo, Done, Daily and other organs (operations); Questions + notifications (request and answer path); `library/` (all reads and writes); Diary machine history (events, progress, results and failures); Missing-info finder (required-field checks); Clock (local time); Scheduler and Timeline data through Librarian operations.

**Authority and boundaries:** The Librarian is the only coordinator, cross-module initiator, storage authority and universal ID issuer. Organs expose defined operations; they do not coordinate other organs or independently read/write the library. User-authored dispatch rules and explicit commands authorize configured internal steps. An interpreted future plan is presented as a GHOST Block for the user to validate, move, postpone or remove.

**Event model:** Each event has a channel (route/context) and a text flow (content passed through configured steps). They are separate. Rules may inspect/transform text, extract values, pass arguments and emit another event with its own channel and text.

**Recovery:** Restore interrupted work without repeating completed steps; retain a cursor; report unrecoverable failures. Exact replay, cursor ownership, loop detection and failure-path behavior remain open. Do not silently truncate valid rule chains.

### rules.toml (built) <mark>🟢 CODED</mark>

**Functions / directives:** `on`, `prefix`, `run`, `emit`. The daemon parses and executes these directives, reloads the rules on each event, and substitutes `{text}`, `{rest}` and `{event}`.

```text
user-authored dispatch rules:
event -> ordered operation steps
re-read rules on every event
each step is executed by the Librarian
```

**Connects to:** LIBRARIAN — selects ordered workflows and organ operations. Rules describe event/action, module and data type, required information, arguments and result routing. A rule may chain Todo creation, Block creation/change, module updates and Diary reporting sequentially. Rules are trusted user configuration; the Librarian does not invent them. Exact syntax/capabilities and rule validation/dry-run remain subjects for the detailed specification.

### modules.toml (idea)

**Functions:** module contracts.

```text
for each organ:
  identity and purpose
  operations
  required/optional inputs + types
  outputs + types
  success, failure and invalid-input responses
  information supplied by Librarian vs returned by organ
```

**Connects to:** LIBRARIAN — tells it what each module can receive and return. The user maintains `library/modules.toml`; the exact schema remains open.

### Interpreter (partial)

**Functions:** `split_sentences()`, `sentence_type()`, `detect_topic()`, `derive_facts()`, `suggest()`.

```text
INTERPRET(text):
  split into sentences and normalize
  identify literal words and phrases
  repeatedly apply meaning rules until no new facts
  evaluate suggestion rules using derived facts
  fill placeholders; allow multiple matches; deduplicate
  identify contradictions
  return structured facts and suggestions

pure transformation: no file I/O, dispatch or authorization.
```

**Connects to:** LIBRARIAN — returns structured facts/suggestions for configured dispatch. One sentence may yield many facts. An uncertain future intention may suggest a GHOST Block; a contradiction may be reported to the user. Interpretation itself does not create records or authorize actions.

### Interpretation rules (idea)

**Functions:** word/phrase → meaning/fact; meaning/facts → suggestion.

```text
hand-written rules:
literal phrase -> derived fact
derived fact -> further fact or suggestion
candidate lexical resources: WordNet / FrameNet / VerbNet
```

**Connects to:** Interpreter — supplies patterns and meaning/suggestion rules. Candidate lexical resources are not selected dependencies; coverage and licenses must be checked. Whether rules may learn from user answers is open; no silent rule changes.

### Todo (partial) <mark>🟢 CODED CORE</mark>

**Implemented functions:** add, list, mark completed, mark deleted; stream snapshot folding and ID normalization. `info`, edit, missing-field checks, import/decoder, prerequisites and subtasks are not implemented.

```text
record:
  id, title, is_done, tags
  prerequisites, subtasks
  optional duration, time, place, notes and other metadata

remove -> removed collection, not hard deletion
is_done and tags are independent
prerequisites and subtasks are distinct relationships
```

**Connects to:** LIBRARIAN (all operations/storage); Missing-info finder (required fields); Scheduler (open Todos); Done (completion relationship); Daily (generated copies); Blocks/Timeline (planned time). A prerequisite may block multiple Todos; e.g. D = E + F + G. Whether relationships form a strict tree or general graph remains open. The current implementation's completion cascade through `blocks` is not the final relationship contract.

### Done (idea)

**Functions:** add, list, info.

```text
accomplishment
actual_start, actual_end
optional linked Todo
may exist without a Todo
```

**Connects to:** Todo (completion and relation); Blocks (finished activity); Diary (recorded accomplishments); Timeline (past). Done is a separate collection and records what actually happened. Scheduled end time alone never proves completion.

### Daily (idea)

**Functions:** define, generate_due().

```text
for each definition due today:
  if this occurrence was not already generated:
    create a distinct Todo copy
```

**Connects to:** Todo — generated occurrences enter the main Todo collection. Recurrence candidates include every day, every two days and weekly. The daemon checks due definitions; duplicate prevention is required. Daily definitions and their Todo occurrences are distinct.

### Questions + notifications (idea)

**Functions:** `ask(fields)`, `notify()`.

```text
question/request is one event
answer is a later, separate event
notification presents choices or fields
answer event returns to Librarian
Librarian resumes the saved work cursor
```

**Connects to:** LIBRARIAN — receives requests and later answers. The Librarian remains available between the request and answer events. Notifications also cover ghost-time prompts, contradictions, failures and other configured reminders. At a ghost's proposed time, ask what the user is doing; if occupied, the ghost may move. A notification panel is intended; its visual design is postponed. The example "you slept badly, here is what you should do" is only a possible rule-based reminder based on recorded context, not a claim that the software knows the user's mental state.

### Missing-info finder (idea)

**Functions:** `find_missing(todo)`.

```text
inspect required fields for a Todo
collect missing values (e.g. when? how long? where?)
return the missing-field list to Librarian
Librarian asks through Questions
```

**Connects to:** Todo (metadata/required fields); LIBRARIAN (coordination); Questions + notifications (ask for missing information). Never invent duration, time, location or other required information. A question may be asked again if the answer still leaves required information missing; there is no global one-question-per-field rule.

### Scheduler (idea)

**Functions:** `schedule()`, `random_todo_for_tomorrow()`, `deadline_check()`.

```text
horizon = 7 days
for each open Todo:
  ask for missing required information
  find earliest compatible gap
  if a suitable gap exists:
    create GHOST Block
  otherwise leave unscheduled

fill one Todo at a time
if proposed time is occupied, Librarian decides where ghost wanders
if deadline approaches, suggest moving the Todo earlier
```

**Connects to:** Todo (open plans and metadata); Blocks (GHOST placement); Timeline (existing occupied intervals); Clock (NOW); Questions (missing information); LIBRARIAN (all coordination). No fixed periodic recalculation. Compatibility may depend on activity and location layers. A free interval is not automatically suitable if location/context conflicts.

### Blocks (idea)

**Functions:** create, move, stretch, trim, info.

```text
id, start, end
layer: activity | location | later layers
state: GHOST -> PLANNED -> ACTUAL -> done

early start -> move to immediately after NOW; record actual start
early finish -> trim unused trailing interval; record actual end
new large Block -> future Blocks may scooch and jiggle
conflicting activities on same layer -> ask user what happened
```

**Connects to:** Scheduler (ghost placement); Timeline TUI (display); Todo/Daily/Done (optional relationships); LIBRARIAN (creation, conversion, storage and edits). Blocks may be independent (e.g. sleep) or related to a Todo, Done or Daily occurrence. One actual occupation at a time; independent layers such as location may overlap. Flexible movement, pinning, priority and stretching rules remain open. A later habit system may allow good-habit Blocks to displace bad-habit Blocks, but this is postponed. Cross-midnight Blocks must preserve start/end dates, local times, timezone and daylight-saving behavior.

### Timeline (TUI) (idea / prototype direction)

**Functions:** `draw_day()`, `hour_ruler()`, `now_line()`, `zoom()`.

```text
blocks = LIBRARIAN.get_blocks(range)
draw time ruler
draw Blocks by layer
draw NOW line: ▼ YOU NOW
never reads files or writes storage
```

**Connects to:** LIBRARIAN — requests Blocks for a date range and submits edits through it; Blocks — display. Timeline is a monitor/view, not a storage owner or scheduler. Initial layers: activity/occupation and location; more are undecided. The activity layer allows one actual occupation at a time. A seven-column weekday view was an experiment, not a final decision. The intended Timeline is continuous, with agenda/day, week and calendar zoom ideas; the Linux TUI is temporary and mobile UI is later. Location may come from explicit user input or future iOS signals; inference policy remains open.

### Clock (idea; local-time call embedded in daemon) <mark>🟢 CODED PRIMITIVE</mark>

**Implemented primitive:** daemon uses `chrono::Local::now()` for Diary timestamps and log timestamps. A separate Clock organ with a module contract and `now()` operation is not implemented.

```text
read OS local date/time and timezone
no application network request
```

**Connects to:** LIBRARIAN and Scheduler — supplies current local time and date. OS accuracy and synchronization are outside application behavior.

### library/ (built as current storage root) <mark>🟢 CODED</mark>

**Implemented storage paths:** `library/rules.toml`, `library/data/`, per-stream `stream.jsonl` and counters, browser Diary files, Todo snapshots, event/log files. The planned `modules.toml`, complete removed-record collection and full organ collections are not implemented.

```text
library/
  modules.toml
  rules.toml
  data/...
  removed/...
  librarian event history
only Librarian reads/writes project library
```

**Connects to:** LIBRARIAN — sole storage authority. The current implementation includes `library/data/librarian/events.log` and append-only per-program `stream.jsonl` files; the exact final layout and storage engine remain open. Data stays on-device. Encryption at rest and key management are postponed. Stable non-reused universal IDs, validation, safe writes, schema versions and restart recovery are requirements; atomic replacement, snapshots, replay, backups and final format remain technical decisions.

### Diary log (partial) <mark>🟢 CODED PART</mark>

**Implemented part:** browser Diary entries are appended to dated files; daemon events/command outcomes are appended to `library/data/librarian/events.log`. Full structured event history, per-step cursor history and the planned question/resume audit trail are not implemented.

```text
user line: original input remains intact
machine history:
  event submitted
  each processing step and cursor
  result or failure report
append-only history; do not edit old history lines
```

**Connects to:** LIBRARIAN — event history and audit trail; Notes (postponed) — a selected/highlighted Diary passage may be copied to a structured destination. The event history is a machine-written part of the Diary, not an Interpreter or decision-maker. Diagnostic logs must not contain raw user text.

### English phrase list (idea)

**Functions:** phrase → meaning.

A public, pre-AI English phrase/meaning resource sits beside the user's own rules and local lexical resources. It supplements, rather than replaces, hand-written interpretation rules.

**Connects to:** Interpreter — phrase meanings and patterns. Candidate lexical resources and licensing are detailed below.

### Notes (postponed) (idea)

**Functions:** dictionary, encyclopedia, questions notebook, writing corner, general notes.

```text
highlight/select a Diary passage
-> copy it to a structured destination
each destination has its own purpose and style
```

**Connects to:** Diary log — selected passages can be copied; future search/review suggestions may resurface saved material. The large notebook may also hold given-up and not-doable Todos.

### Later (postponed)

**Branches:** notes and research collections; importer; habit maker/quitter and sleep tracking; material-readiness gauge; allowed-time and anti-lists; bucket list; systemwide search/tags; rules validation/dry-run; onboarding/daily briefing; OS activity observations; local diagnostics panel; Arduino/sensor input; mobile interface; companion website; Obsidian integration; mascot/book-cube concept.

These are future ideas, not current implementation requirements. Full details, examples, historical alternatives and scope exclusions are preserved in the detailed branches below.

## Map of the detailed branches

The following specification is part of this map. Each link opens the expanded branch containing its requirements, examples, decisions, implementation status and open questions.

- **Purpose, philosophy and global constraints:** [Principles](#principles), [Product purpose and experience](#product-purpose-and-experience).
- **Librarian, modules, rules and event routing:** [Architecture: modules and the librarian](#architecture-modules-and-the-librarian), [Confirmed coordination decisions](#confirmed-coordination-decisions-2026-12-16), [Module operation contracts](#module-operation-contracts-still-to-define).
- **Interpreter and language resources:** [Candidate English lexical and semantic resources](#candidate-english-lexical-and-semantic-resources), [Interpretation rules prototype](#interpretation-rules-prototype), [Interpretation and event history](#relationship-between-interpretation-coordination-and-event-history).
- **Event history, IDs and recovery:** [Event history prototype](#event-history-prototype), [Persistence and data integrity](#persistence-recovery-and-data-integrity-requirements).
- **Runtime and module boundaries:** [Runtime and startup](#runtime-and-module-design-principles), [Module and interface boundaries](#runtime-and-module-design-principles).
- **Browser, terminal and capture paths:** [Implementation checklist](#librarian), [How to run](#how-to-run).
- **Todo, Done and Daily:** [Todo design](#todo-plans), [Done and completion](#done-the-past), [Daily](#daily).
- **Blocks, Scheduler and Timeline:** [Timeline and scheduling](#timeline), [Timeline layers and conflicts](#timeline-time-layers-and-placement-behavior), [Flexible Blocks and actual time](#timeline-time-layers-and-placement-behavior).
- **Clock and time semantics:** [Clock](#confirmed-coordination-decisions-2026-12-16), [Cross-midnight and local time](#timeline-time-layers-and-placement-behavior).
- **Storage and security:** [Persistence and data integrity](#persistence-recovery-and-data-integrity-requirements), [Postponed safety](#safety).
- **Future branches:** [Postponed](#postponed), including Notes, Importer, Trackers, Habits, Learning-material readiness, Allowed-time and anti-lists, onboarding, diary suggestions, additional inputs, integrations and mascot concept.
- **Historical alternatives and exclusions:** [Historical proposals and experiments](#historical-proposals-and-experiments-not-current-requirements), [Source-note audit and precedence](#source-note-audit-and-precedence).

---

# Detailed project specification

## Principles

- **The Librarian is the Brain.** It is the only coordinating and decision-making
  component. Organs are simple tools with defined inputs, outputs and operations; they do
  not think or coordinate independently.
- **One authority.** Every input, request, addition, edit and removal goes through the
  Librarian. It alone reads and writes the project's `library/` directory and owns the
  universal ID allocator.
- **One FIFO execution line.** The Librarian processes one queued item at a time, one
  operation step at a time. It marks progress and reports failures rather than silently
  abandoning work.
- **Personal and single-user.** The initial product is for one person's own
  records and daily life. Multi-user collaboration and shared accounts are not part of
  the present design.
- **One app.** The diary page is not just an input box. Diary, daily, todo, done, timeline,
  notes and librarian only work together.
- **Safety first, offline.** The information is crucial. It stays on the device and nothing
  leaves it.
- **The software is a tool, not a person.** It processes information and may suggest
  actions, but it does not simulate a human, speak as a persona, or write on the user's behalf.
- **Prototype and destination.** The current prototype uses Linux, a browser Diary and
  terminal programs. The intended full application is mobile (iOS). Separate executables
  versus in-process functions are implementation details, provided every operation goes
  through the Librarian.
- **Time model:** todos are plans (future), dones are the past, diary updates are now.
- **One continuous timeline** molded into the user's life as time flows.
- **Logs are hidden**, like dotfiles, but live on the same pages as the user's own log.

---

## Product purpose and experience

The project exists to help the user manage time and everyday life in a way that protects
personal well-being. It is not meant to turn life into a productivity scorecard or make
the user behave like a machine.

- **Human first.** The system can record, structure and reason about activities, but it
  cannot experience them. Feelings and lived experience matter more than a numerical
  account of the day. The software should support a person rather than measure or punish
  them.
- **A tool, not a dependency.** An early description called the app a "prosthesis for the
  scrambled mind": something that helps organize attention and life. A successful outcome
  is that the user becomes more able to manage life without depending on the app.
- **Non-punitive organization.** A large backlog should not confront the user as one
  frightening wall of overdue work. The app should help the user digest, group, review
  and surface relevant items without hiding or destroying the underlying records.
- **Convenient capture.** Adding information should be quick and trustworthy. The app
  should start quickly, keep the input path simple and avoid making ordinary capture
  cumbersome. The current browser Diary and terminal commands are prototypes for this
  experience; the eventual mobile input surface is not yet designed.
- **Privacy by default.** Convenience and inconvenience are deliberate signals: private
  information should not be exposed casually. Access should be narrow by default and
  widened deliberately.
- **A continuous account of life.** The intended Timeline should account for ordinary
  time as well as notable tasks: sleep, work, meals, rest and other periods matter too.
  A complete timeline is an aspiration, not permission to invent unrecorded events.
- **One active occupation at a time.** The occupation layer should represent one actual
  activity at a time. Other independent layers, such as location, can describe the same
  interval at the same time.

The user originally described the project as a way to resist a life organized entirely
around industrial productivity and calculation. This is design rationale, not a feature
that the software should preach or enforce.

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

The Librarian is the only coordinator and initiator of cross-module work. An
interface or organ can submit an event/input to it, but an organ does not decide
which other organ should act. The Librarian reads the module descriptions and rules,
then invokes the required operations and passes their results to the next step.
The user grants authority through explicit commands and the rules they write; the
user does not need to approve every internal step of a configured chain. An
interpreted future plan is different: it first appears as a ghost Block for the
user to validate, move, postpone or remove.

Dispatch rules are user-authored configuration. They describe which event or action
is being handled, which operation is required (such as `add` or `rm`), which module
and data type are involved, what information must be obtained, and where each result
goes. The user writes the rule database and decides how the organs are connected.
A rule can be a chain of many small steps. For example, one event may add a Todo,
create or change a Timeline Block, update another module and write the results to the
Diary log, all sequentially. Each step does one thing; the Librarian performs the steps
in order. The user-authored rule database is trusted configuration, not a place where
the Librarian independently invents its own behavior.

Events have channels and a text flow. The channel identifies the route/context for
handling an event; the text flow is the content passed through that route and through
the configured steps. These are distinct parts of the mechanism. Rules may inspect or
transform the flowing text, extract portions, pass values to an organ, and emit another
event with its own channel and text. The exact syntax and full set of operations belong
to the rule system.

The intended files are:
- `library/modules.toml`: manually authored module descriptions and operation
  contracts (what each organ can receive and return).
- `library/rules.toml`: dispatch/action rules that connect events to module operations.
- A separate interpretation-rule resource/file: language patterns, phrase meanings
  and derived facts.

Interpretation rules and dispatch rules are separate responsibilities. The current
dispatch rules use TOML.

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


### Confirmed coordination decisions (2026-12-16)

- The Librarian is the Brain: the only coordinating and decision-making component. Organs
  are simple tools with defined inputs, outputs and operations; they do not think or
  coordinate independently.
- Every interface uses the Librarian: browser, terminal commands, future mobile UI and
  internal rules. A command such as `todo add buy milk` is an input adapter, not an
  independent Todo authority.
- An organ may be a Rust function, module or separate executable. Its physical form is
  an implementation detail; its operation contract and Librarian-only data path matter.
- The Librarian maintains one FIFO queue and one execution lane. It processes every chain
  one step at a time; independent organ operations do not run in parallel.
- Configured rules may contain multiple sequential steps and involve multiple organs.
  Dispatch rules and interpretation rules are separate responsibilities and rule sets.
- The user manually writes the module registry, intended as `library/modules.toml`.
  Dispatch workflows remain in `library/rules.toml`.
- Explicit commands need not be confirmed step by step. For example, `todo add` is
  carried out and reported. Ordinary diary interpretation creates ghost Blocks that the
  user may validate, move, postpone or remove.
- The Librarian asks the user when required information is missing. It does not invent a
  duration, time, location or other required field.
- Ghost placement has no fixed recalculation timetable. Place the ghost in a suitable
  gap; if that gap becomes occupied, the Librarian decides when and where it should
  wander to another suitable gap.
- Browser-session token details are not a priority for the temporary Linux prototype.
  Revisit authentication when designing the mobile application.

- The event history is a machine-written part of the Diary. Diary lines are either
  user-written entries or machine-written records. An event is a request/disturbance:
  an interface or organ gives new input to the Librarian.
- Events and user records draw IDs from one universal Librarian-controlled ID system.
  The exact ID representation remains open.
- Todo completion state (`is_done`) and tags are independent. Todo and Done have separate
  data files/collections. A Done may originate without a Todo.
- Removing a record removes it from active lists and moves it to a removed collection;
  it is not a hard deletion from all history.
- Todos support both subtasks and prerequisite relationships. Whether the dependency
  structure is a strict tree or a more general graph remains open.
- Daily definitions recur on a configured schedule and create new Todo copies in the
  main Todo collection. An occurrence must not be generated twice.
- Timeline information is layered. The first two layers are activity/occupation and
  location; additional layers are undecided. Blocks can exist independently or relate
  to a Todo, Done or Daily occurrence.
- When competing activities overlap on the same layer, ask the user which actually
  happened. Do not automatically choose.
- The full application is intended to be mobile (iOS). The present Linux/browser/TUI
  version is a prototype; executable boundaries are an implementation detail.
- The application is offline: no application data leaves the device. The OS local system
  clock is the time source. Clock accuracy and OS time synchronization are outside the
  application's network behavior.
- Encryption at rest is desired but postponed for the current build. Operational
  diagnostic logs must not contain raw user text.

### Candidate English lexical and semantic resources

The initial language is English. The Interpreter is rule-based and uses local
lexical/semantic resources rather than requiring a generative AI model. Candidate resources:

- [Open English WordNet](https://en-word.net/): word senses grouped into synsets and
  semantic/lexical relationships. The community release is CC BY 4.0; attribution is
  required.
- [FrameNet](https://icsi.berkeley.edu/projects/framenet-project/): lexical units,
  including multiword expressions, linked to semantic frames and participant roles.
- [VerbNet](https://verbs.colorado.edu/verbnet/): verb classes, thematic roles,
  selectional preferences and syntactic/semantic frames.

These are candidates, not selected dependencies. Coverage and licenses must be checked
before bundling. They supplement the user's own interpretation rules.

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

The relationship is established: interpretation rules derive facts and possible
suggestions; dispatch rules specify which module operation to call, with what
arguments and where its result goes. They are separate rule sets. The Librarian
uses the Interpreter's structured output as input to the configured workflow.

The technical iteration limit is an implementation safeguard, not a user-facing
setting. The user did not want to spend time choosing its numeric value; the system
should derive facts until no new facts remain and protect itself internally against an
accidental endless rule cycle. The separate phrase "just ask once" was given while
discussing this question but its intended scope was unclear, so it is not treated as a
general one-question-per-Todo or one-question-per-field rule.

### Event history prototype

The event history is append-only: new records are appended and old history lines are
not edited in place. Each event/history record has a timestamp and a versioned payload.
The user's later decision is that events and all module records share one universal ID
system owned by the Librarian. The earlier prototype's separate event-ID namespace is
superseded.

At initialization, the event-history prototype scans its existing records and counter
state to recover the next universal ID without reusing an existing ID. Payloads carry
a schema/version field. This is prototype behavior; the final universal ID format and
counter-recovery procedure still need a precise implementation contract.

The event history is intended to support auditing and post-mortem debugging.
It is also identified as a possible source for future processing cursors and
undo/recovery facilities. These uses are goals, not fully specified behavior:
the cursor format and ownership, replay rules, undo semantics, retention,
concurrent access, and behavior when a write fails still need decisions.

The Diary's machine-written history records events, processing steps, results and
failures. It does not interpret their meaning or decide which organ should act;
interpretation and coordination belong to the Librarian's processing pipeline.

### Relationship between interpretation, coordination, and event history

The responsibilities are distinct:
- The interpretation stage derives facts and possible suggestions from incoming text.
- The Librarian coordinates work. It reads module descriptions and configured dispatch
  rules, invokes operations, receives results and handles storage.
- Machine-written Diary history preserves events, results, processing state and failures.

The flow is specified in the whole-system pseudocode: an input creates an event, the
event is written as a machine-written Diary record, it enters the Librarian's FIFO queue,
and its configured rule chain is processed one step at a time. Interpretation produces
structured facts/suggestions; dispatch rules convert those into module operations.
Results and failures are recorded in the Diary history.

### Module operation contracts still to define

Each module description in the library must specify, in a consistent machine-readable
way:
- The module's identity and purpose.
- The operations it exposes.
- Required and optional input fields and types for each operation.
- Output fields and types returned by each operation.
- Success, failure and invalid-input responses.
- Which information the Librarian supplies and which information the module returns.

The intended description file is `library/modules.toml`, written and maintained by
the user. The exact field schema remains to be finalized. The Librarian remains
responsible for dispatch and storage; a module performs only the work defined by its
own contract.

### Runtime and module design principles

The Librarian is intended to be a persistent local daemon. It should start when the
device starts, remain available between user interactions and restore its working
state after restarts. It should be ready to respond quickly without constantly
consuming significant CPU. Non-urgent work may be deferred to a more convenient
time rather than keeping the machine busy. The existing Linux prototype uses a
systemd user service; the final mobile runtime will need a platform-appropriate
equivalent.

Module boundaries are based on responsibility, not on visible tabs. A module hides
one kind of decision or data behavior that may change independently. The old design
notes call this the Unix philosophy: each organ should do one job well, accept
information and return information so tools can work together. It should not need
to know which screen is currently open.

Rust functions, library modules and separate executables are all acceptable
implementations of an organ. For example, the Todo terminal command is only a
convenient input adapter: a command such as `todo add buy milk` submits a Todo
addition to the Librarian. The current Todo binary is not intended to become a
separate source of authority or storage manager. Likewise, a future Timeline TUI
asks the Librarian for Blocks and submits edits through it.

The core data and operations should not depend on a particular interface toolkit.
The temporary Linux version may use a browser Diary and a terminal/TUI, but the
intended mobile application must reuse the same domain behavior without requiring
Ratatui, Crossterm or the browser frontend.

### Timeline module

The timeline is a monitor. To display a day, it asks the librarian for that day's
blocks. The librarian retrieves the relevant records from the project's
`library/` directory and returns them. The timeline exposes the blocks on screen.
It does not independently search library files, manage block storage, or perform
data conversions.

### Initial scheduling example: incomplete Todos and ghost time

One of the first behaviors to build toward is a rule that finds incomplete Todos,
obtains missing information from the user, and places suitable Todos on the Timeline
using a **ghost time**. "Zero inertia" is not currently a numeric Todo field. A ghost
time is a proposed placement, not a time the user has explicitly pinned or confirmed.

For example:

- The user has a todo: `Make a pie`.
- Its metadata says it takes `30 minutes` and should be done `at home`.
- The Timeline has a free one-hour gap tomorrow from `20:00` to `21:00`
  (8–9 in the evening), at a place compatible with the Todo.
- The Librarian checks that the Todo contains the information needed for placement.
  If its duration, location or another required field is missing, the appropriate
  organ identifies the missing fields and returns them to the Librarian.
- The Librarian invokes the question/input organ to ask the user. For example:
  "You said you will bathe. When?" The user supplies the missing value; the system
  does not invent it.
- The Librarian finds a compatible free gap and puts a ghost Block there.
- The ghost is only a proposal. The user validates it to turn it into a normal
  planned Block, or moves, postpones or removes it.
- When the proposed time approaches or arrives, the notification system asks what
  the user is doing. If the user is occupied with something else, the ghost moves
  to another suitable gap. If the user does the task, the actual start and finish
  are recorded and the work becomes a Done record.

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
- [ ] FIFO queue, per-event processing cursor and restart recovery #daily-work
- [ ] Read manually maintained module contracts from `library/modules.toml` #daily-work
- [ ] Single universal ID allocator used by every organ and event #daily-work
- [ ] Hidden log pages shown next to the user's own log #secondary

## Diary (the browser input)
- [x] Browser diary input; Enter saves the line to `library/data/browser/<date>/<time>.diary`
- [x] A diary line starting with `todo ` makes a todo; the line is also kept as a diary entry (intended)
- [ ] **Interpreter:** the diary is connected to an interpreter that reads each line and decides what it is (a todo, a done, something happening now, a past event, a plan, a timed entry such as `14:00-15:30 Dentist`) #daily-work
- [ ] A line that says something is done creates an accomplished record (a done), not only a mark on a todo #daily-work
- [ ] Diary lines can mean now, past or plan #daily-work
- [ ] Distinguish user-written Diary lines from machine-written event/history lines #daily-work
- [ ] Local English lexical/semantic resources and interpretation rules #daily-work
- [ ] Notify the user when explicit Todo commands are processed #easy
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
- [ ] **Tags:** Todo tags are separate from the `is_done` completion field; tags do not replace completion state. Tags are managed by the Librarian and can be given to any item, not only Todos. The librarian uses them like a real librarian: items are the "books", the tags place them on "shelves", and the librarian knows who needs to "read" each one (which organ gets it). Only an analogy, but the librarian really acts this way #daily-work

## Done (the past)
- [ ] A done list: the inverse of the todo list #easy #serotonin
- [ ] Dones are information about the user's life, not just marked todos #daily-work
- [ ] A done created from the diary is a record with a time of its own #daily-work
- [ ] Store Done records separately from Todo records; allow standalone Dones #daily-work
- [ ] Dones sit on the timeline as the past #daily-work

## Daily briefing
- [ ] A short summary shown the first time the app is opened each day: what is on today, what is overdue, what to focus on. Pulled when you open the page, not pushed. _(think about it: the wording and the idea are not settled)_ #secondary

## Daily
- [ ] Daily list: things that come back every day or every weekday #daily-work
- [ ] A view of "today" that mixes daily items, todos and dones #daily-work
- [ ] Daily items land on the timeline #daily-work
- [ ] Daily recurrence creates a new Todo copy for each due occurrence; prevent duplicate generation #daily-work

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
- [ ] Define independent Timeline layers; activity/occupation and location are the first two #daily-work
- [ ] Define Block fields for GHOST versus normal/validated placement #daily-work
- [ ] Flexible future Blocks can move/stretch to accommodate new Blocks #secondary

## Timeline
**Current development focus: timeline.** Work on this part as one focused subsystem
before moving on to other parts of the larger project.

One continuous Timeline that is also the calendar: zoomed in it reads as an agenda;
at a week scale it shows the flow of the week; zoomed farther out it reads as a
calendar/month view. The user also imagined a view that could fold/wrap into seven
weekday columns. That is a visual experiment, not a finalized layout. The Timeline
is an organ of the application, not a standalone data manager. It is currently
expected to have a TUI in the temporary Linux prototype; the final mobile UI is
postponed.

The Timeline asks the Librarian for Blocks in a date range. The Librarian retrieves
and returns the records; the Timeline displays them. The Timeline does not read
library files, own Block storage or convert other records into Blocks. It is a
read/display interface at first; exact editing interactions are not finalized.

- [ ] Date and time indicators #easy
- [ ] A "now" indicator #easy #serotonin
- [ ] Display the day's blocks returned by the librarian #daily-work
- [ ] Day-scale 24-hour view, date navigation and historical-day inspection. Blocks should
  use start/end times and make duration visually apparent; the "now" marker should track
  the system clock. #daily-work
- [ ] Explore selecting, moving, resizing/stretching and moving Blocks to another date;
  any edit must go through the Librarian and update the authoritative Block record. #secondary
- [ ] Display overlaps clearly and show which Timeline layer each Block belongs to. #daily-work
- [ ] Let the user review/edit structured fields extracted from Diary text before
  validating a proposed plan. #secondary
- [ ] Block information page #secondary
- [ ] A gauge for "now" that paints the user's life #secondary
- [ ] Notification system and notification panel for ghost Blocks, prompts and reminders #daily-work
- [ ] Ask user at ghost time what they are doing; move ghost to another gap when occupied #daily-work
- [ ] When a ghost's proposed gap becomes occupied, the Librarian decides when and where to move it to another suitable gap #daily-work
- [ ] Record actual start/end; early start moves a Block to now and early finish trims unused time #daily-work
- [ ] One-week scheduling horizon and deadline-incoming suggestions #daily-work


### Record relationships and lifecycle details retained from the earlier notes

**Todo organization.** A Todo is a plan, not an already-scheduled Block. It may have
a title, notes/specifications, tags, a group, optional due date/deadline, estimated
duration, place/context, priority/urgency, creation time and relationships to other
Todos. Not every field is mandatory. Missing required information is found by the
appropriate organ and asked from the user. The user also needs a review operation
for going through Todos and correcting their metadata.

Older notes proposed these Todo groups: easily done/quick wins, needs daily work,
resurfaces every day, secondary, and feel-good ("serotonin") items. Other proposed
classifications were long-running tasks, tasks blocked by another Todo, due-dated
tasks, urgency and creation date. These are retained as candidate organization
methods, not a finalized group vocabulary. Tags remain separate from the
`is_done` field; one Todo may carry several tags. The default Todo presentation
should avoid making a very large backlog equally prominent, while still allowing
the user to inspect the complete collection.

**Dependencies and decomposition.** A Todo may depend on another Todo before it can
begin. A prerequisite can be required by many different Todos. A Todo can also be
broken into child parts: for example, Todo D may contain E, F and G, and completing
the required parts completes the larger task. These are related but distinct
relationships (prerequisite versus subtask). Their exact data structure is open:
the user described a branching tree, while shared prerequisites can form a more
general dependency graph. Do not confuse these links with the current prototype's
`blocks` list, which cascades completion; that implementation behavior is not
yet the final dependency contract.

**Done records.** Done is a separate collection/file and records what actually
happened, not merely a Todo disappearing from the active list. A Done may be
created directly from Diary text without any Todo. When a Todo is completed,
its `is_done` state is updated and a distinct Done record may be created and
linked to it. Actual start/end time and other known information belong to the
accomplishment record. Done history should remain available for the Timeline.

**Daily definitions and occurrences.** Daily is a recurring list of Todo-like
definitions, not a list of completed occurrences. A daemon-side process checks
which definitions are due and adds a new copy to the main Todo collection:
daily, every two days, weekly or another configured recurrence. Each generated
copy is a distinct Todo occurrence and must not be generated twice for the
same recurrence date. A Today view may combine Daily items, ordinary Todos
and Dones. Daily definitions and their generated occurrences must remain
distinguishable.

**Habit is a later, separate concept.** The older notes also describe a Habit
maker/quitter: creating good routines to occupy time previously used by unwanted
habits, while tracking both starting and quitting habits. This is not the same
as Daily recurrence. Habit definitions, their dated occurrences/check-ins,
targets and actual results need their own design when that module is resumed.
Examples from the notes include sleep routines, waking time, going to school on
weekdays, and recording a count when trying to reduce smoking.

**Blocks and templates.** A scheduled Block has a time interval and appears on
the Timeline. It may be created directly by the Librarian or connected to a
Todo, Done or Daily occurrence; it may also exist independently (sleep is an
example). The earlier notes also proposed reusable Block templates, such as
"guitar practice — 20 minutes" and "guitar practice — 1 hour", which can be
placed into a schedule. Whether templates are a separate record type from
scheduled Block instances remains open.

### Timeline time, layers and placement behavior

The Timeline has several parallel information lines describing the same person
over the same time span. The first two are:

1. **Occupation/activity:** what the user is doing and where their time is going.
   Only one competing occupation should be treated as the actual activity at a time.
2. **Location:** where the user is.

Other lines/layers are undecided. Different layers can overlap: "studying" can
occupy the activity line while "in the library" occupies the location line for
the same interval. Two conflicting activities on the same line cannot both be
treated as the one that really happened; the Librarian asks the user to resolve
the contradiction.

A gap is initially considered free when no Block occupies the relevant layer.
Location and other compatibility requirements may also matter. Scheduling uses
a one-week horizon. The Librarian fills suitable gaps one Todo at a time. A
separate deadline-incoming rule can notice approaching deadlines and suggest
moving relevant Todos earlier. No independent periodic recalculation schedule
is required: the Librarian decides when a ghost needs to move, especially when
its proposed gap becomes occupied.

A future Block may be flexible. The user gave the example of inserting a
10-hour PC gaming Block tomorrow and having other future Blocks "scooch and
jiggle" to make room. Later Habit rules may also let a good-habit Block take
space from a bad-habit Block. The exact movement, priority, pinned-time and
stretching rules are open; do not implement a rigid displacement policy by
guessing.

When a planned activity starts before its ghost/scheduled time, its Block moves
to immediately after the current time and records the actual start. When it
finishes early, the unused trailing part of the Block is cut off and the actual
end is recorded. A scheduled end time alone never proves the task was completed.

Time handling must also preserve activities that cross midnight. Earlier examples
include sleeping from 21:00 or 23:00 until 06:00 the next day. The original start
date, end date and local times must remain correct. Date/time validation,
timezone behavior and daylight-saving transitions need tests; a valid overnight
Block must not be truncated or assigned to the wrong day.

**Location inference remains open.** One earlier note says that when the user
reports doing something in a library rather than at home, that location should
be recorded automatically, while also suggesting that the rest of the interval
may be understood as time at home. This note is ambiguous about the default
location and how gaps between explicit locations are inferred. The system must
not silently decide that policy without a clearer rule.


### Persistence, recovery and data-integrity requirements

The storage mechanism must remain under the Librarian. The precise file layout and
storage engine are not all finalized, but the older notes contributed requirements
that should remain visible:

- Use stable, non-reused universal IDs across modules and events.
- Validate data when it is loaded; malformed data must not silently destroy other
  valid records.
- Save important changes safely and avoid treating partially written files as valid.
  Atomic replacement is a candidate technique where appropriate.
- Preserve relationships, timestamps and historical records.
- Keep enough schema/version information to evolve stored records and rules safely.
- When the process is interrupted, recover or recreate incomplete work without
  repeating already completed work. Report unrecoverable failures.
- A view/cache may be rebuilt from authoritative stored data; it must not become a
  competing source of truth.

Older alternatives included separate JSON files, SQLite, an append-only JSONL history
with a foreground view derived from it, and rebuildable snapshots. The current project
uses Librarian-managed collections/streams, but the final storage format, replay model,
snapshot strategy, schema-upgrade method and backup policy remain technical decisions.
ULID was an earlier ID-format candidate; it has not been selected.

## Whole-system pseudocode

The complete system-level execution flow is maintained separately in
[PSEUDOCODE.md](PSEUDOCODE.md). It covers startup, events, FIFO processing,
module operations, interpretation, missing information, ghost scheduling,
completion, Timeline behavior, notifications/recovery and the Clock.

Keep the pseudocode aligned with the decisions and requirements in this
specification. **OPEN** marks behavior that is not yet fully specified.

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
- [ ] Detailed safety controls: passphrase to key with Argon2id and per-record XChaCha20-Poly1305, key kept in memory only with an idle lock, file permissions 700/600, logs that never contain entry text, no passphrase recovery
- [ ] Design authentication/session handling for the intended mobile app; do not spend time polishing a browser-only session token for the temporary Linux prototype

## Notes (the big notebook)
- [ ] A huge notebook the user fills while living; given-up and not-doable todos go here #daily-work
- [ ] **Notes:** user selects/highlights Diary entries and copies them into a structured writing destination #secondary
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
- [ ] OS activity logs (for example htop) shown on the timeline
- [ ] Onboarding: two prompts seed an ordinary-day timeline (describe a normal day, then say what you would change)

## Librarian
- [ ] Systemwide tags
- [ ] Rules check and dry-run

## Interface and outside
- [ ] Final UI and mobile interface design (the current browser/TUI surfaces are prototypes) #secondary
- [ ] Notification panel visual design and presentation details #secondary
- [ ] Open tickets #secondary
- [ ] Systemwide fzf search
- [ ] Settings page
- [ ] Arduino-based sensor input
- [ ] A companion website for other users
- [ ] Obsidian integration

## Habits and tracking

- [ ] Habit maker and quitter: help establish good routines and reduce/quit unwanted ones. The idea is to fill time with good habits rather than merely remove a bad habit and leave an empty interval. #secondary
- [ ] Habit definitions, dated occurrences/check-ins, targets and actual results; completing one occurrence must not end the habit itself. #secondary
- [ ] Track countable behaviors the user is reducing (the older example was recording how many times the user smoked). #secondary
- [ ] Sleep/wake routines, weekday routines and other measurable targets. #secondary
- [ ] Later allow good-habit Blocks to override or displace bad-habit Blocks according to explicit rules. #secondary

## Learning-material readiness

- [ ] A material-readiness gauge for a subject the user is learning or working on. It should show whether enough learning/work material is prepared and how long it is expected to last. #secondary
- [ ] Example: the user is learning French and has no book or listening material ready. During the first ten minutes, the user finds a suitable book/audio resource and records a Todo saying it will take about two hours. The system now knows there are two hours of French material ready.
- [ ] The user can state that the prepared material will last a week. The system then marks the user as having enough French material for roughly one week and reminds them to prepare more before it runs out. The concept can also apply to work materials. #secondary

## Allowed-time and anti-lists

- [ ] A list of things the user is allowed to do when free, plus an anti-list of things the user wants to avoid and what to do instead. #secondary
- [ ] The original examples of allowed activities were eating, meal preparation, self-care, bathing and working on the project. These are examples, not a fixed list. #secondary
- [ ] The broader categories in the original notes were: things I am allowed to do; things I do; things I do not want to do anymore; things I do not want to do more; things I no longer do; and things I am not allowed to do. #secondary

## Onboarding and daily briefing

- [ ] Optional "normal day" onboarding: ask the user to describe an ordinary day (wake time, meals, workdays versus days off), then ask what they would like to change. #secondary
- [ ] Optional daily briefing on first app opening of the day: today's items, overdue items and possible focus. Its wording and whether it is needed are not decided. #secondary

## Diary suggestions and review ideas

- [ ] Suggestions may resurface saved notes, bookmarks and things the user meant to read or do, rather than letting them remain forgotten. #secondary
- [ ] Help review and group a large Todo backlog so it becomes digestible. #secondary
- [ ] When Diary entries describe accomplishments, suggest creating Done records; when they describe a possible plan, suggest a Todo/ghost Block. Never assume that every sentence is a task. #secondary
- [ ] Suggest reviewing how the day was spent when the recorded schedule leaves too little room for the user's stated goals. #secondary
- [ ] The earlier notes also proposed reflective prompts that encourage the user to write about worries or problems. The software must not write those reflections on the user's behalf. #secondary
- [ ] A suggestion may be withdrawn when the reason for it is no longer relevant; it must not be acted on after its reason has disappeared. #secondary

## Additional future inputs and observations

- [ ] Mental-chronometry / sensory input experiments, including possible Arduino sensors. #secondary
- [ ] Optional PC activity ingestion (for example, OS activity records or htop-derived usage) into Timeline. If the computer may be used by someone else, the user must identify/confirm who was using it before assigning activity to their life. #secondary
- [ ] If activity ingestion is ever built, explore distinguishing broad PC activities such as work, gaming, reading and browsing, and identifying unwanted doomscrolling sessions. Do not assume an activity category without sufficient evidence. #secondary
- [ ] A local observation/diagnostics panel showing runtime state and useful statistics (for example queue state, processing progress, storage/event counts and the last error). #secondary
- [ ] Explore a rule-based memory-support reminder: for example, when recorded context
  indicates that the user has slept poorly and may be forgetful, surface the important
  things they need to remember. The system must rely on recorded/user-supplied context
  and explicit rules, not claim to know the user's mental state. #secondary

## Notes, dictionary and research collections

- [ ] The user can highlight/select a Diary passage and copy it into a structured destination. The destinations have different purposes and styles. #secondary
- [ ] Big notebook for general notes and ideas. #secondary
- [ ] Dictionary, with user notes beneath dictionary entries. Candidate dictionary sources are listed in `notes/dict.md`. #secondary
- [ ] Encyclopedia. #secondary
- [ ] Questions notebook, where each page is a question and its research/answer. #secondary
- [ ] Writing corner for the user's own ideas, thoughts and words. #secondary
- [ ] Bucket-list module. #secondary

## Import and integrations

- [ ] Import other Todo applications, notes and bookmarks. Imported records should be listed, sorted and grouped before being integrated into the Timeline. #secondary
- [ ] Obsidian integration. #secondary
- [ ] A companion website/social space was mentioned only as a blueprint; it is not part of the current local application scope. #secondary

## Mascot concept

- [ ] The newer visual idea is a magical book with a pitch-black cover. Opening it reveals a black page that unfolds/folds out and takes the shape of a cube. The blackbox-like appearance was previously rejected because it evoked the Kaaba of Masjid al-Haram; the book-to-cube concept is the alternative. #secondary
- [ ] Earlier shimeji behavior ideas: the cube rotates/bounces like a screensaver, clicking opens the app/TUI, dragging it away from a window keeps it away from that window, it may sit above or behind windows or leave the screen, and it has no emotional/pet-like responses. Cursor takeover was an optional later experiment. #secondary

## Historical proposals and experiments (not current requirements)

Older LIFE/Life-OS drafts proposed a conventional local language-model layer (for example llama.cpp or Ollama), prompt templates, token budgets, confidence scoring, embeddings/retrieval over Diary/Done/Notes, and later LoRA fine-tuning on accepted/rejected suggestions. These are historical alternatives, not the current design. The current direction is a manually authored English phrase/meaning and interpretation-rule system coordinated by the Librarian; the project does not depend on a generative language model.

Older notes also proposed a shared vocabulary of tags, groups and text openers, a
system-wide fuzzy search (fzf), and a simple parser that could recognize entries such
as `todo: buy milk`, `finished laundry`, `smoked 3` and
`14:00-15:30 Dentist`. System-wide tags and fzf remain postponed. The phrase examples
are useful parser test cases, not a promise that every sentence will become a record.

One early no-language-model proposal suggested that the shipped phrase/rule library
could be adjusted from the user's answers using simple counters rather than model
training. That is retained as a possible future way to improve rule selection; it is
not yet an agreed learning mechanism and must not change rules silently.

Older drafts also proposed that an AI must obtain a separate yes/no approval before every individual change. That is not the current workflow: the user-authored dispatch rules and explicit commands authorize configured internal steps; interpreted plans are represented as ghost Blocks for the user to validate. The user remains in control of actual plans, conflicts, postponements and removals.

The older project called itself LIFE, Life-OS or Blackbox and used paths such as `~/dortyuzlu`. Those are historical names and storage proposals, not the current repository or library path. Names considered in old notes include `parazilla` and `librian`; no final product name has been selected.

A separate older prototype called MACHINE (including earlier Makhynor/Mashynaar concepts and an experimental 256-slot × 1 KB working-memory sketch) is not a second subsystem of this project. It is historical prototype material. Only generally relevant ideas—persistent local runtime, controlled write jurisdiction, safe restart and an observation panel—are retained here as product requirements or future ideas.


Earlier Rust architecture notes proposed shared `Entry`, `Store<T>` and `Module`
interfaces, with responsibility-oriented components for clock, storage, history,
text parsing, generic module mechanics, domain records, views, routing, input adapters
and the terminal UI. They also proposed keeping domain behavior independent of
Ratatui/Crossterm so a different frontend could be used later. These are useful
architectural candidates, not a requirement to reproduce the old Life-OS file tree:
the current non-negotiable design is that the Librarian remains the sole coordinator
and storage authority.

Older timeline code snapshots experimented with one time view at three scopes (agenda/day, timeline/week, calendar/month), a centered multi-week window, zooming, scrolling and selecting a Block. These are implementation experiments, not a final UI specification. The current agreed direction is one continuous Timeline, a seven-day scheduling horizon and a future mobile interface.

Older specifications also discussed encrypted-at-rest storage from the first event, encrypted per-record JSONL, snapshots, deterministic event replay, schema upcasters, backups before upgrades, and recovery from a truncated final log line. Encryption is currently postponed. Versioning, safe writes, preservation of valid records, backups, replay and detailed crash-recovery semantics remain technical design decisions; do not treat every older proposal as accepted.

Older non-goals included multi-user collaboration/synchronization, cloud backup, cloud AI, external calendar-server integration (Google/CalDAV), publishing Diary entries and voice input in the first version. These remain out of scope unless the user explicitly reopens them. The phone route through Termux was an earlier experiment; the current product destination is a mobile application, with the platform-specific architecture still to be designed.


Dropped for good: the per-path lock, themes, export as JSON and Markdown.


## Source-note audit and precedence

This specification consolidates distinct project-related information from:

- The current repository's `notes/` directory, including `notes/librarian.md`,
  `notes/dict.md`, `notes/name.md` and the files under `notes/ideas/`.
- The organized historical notes archive, including the original vision/feature dump,
  Life-OS project specification, philosophy draft, module philosophy, runtime and
  Diary notes, AI role/suggestion notes, development journal, idea notebook,
  dictionary references and code snapshots.
- Earlier specifications `Project(1).md`, `PROJECT(2).md` and the older MACHINE
  specification, plus project-related discussions and decisions recorded in chat.


The organized archive's project-related source documents included
`Original-vision-and-feature-dump.md`, `AI-generated-project-spec.md`,
`Project.md`, `Project-philosophy-draft.md`, `Whole-project-overview.md`,
`Build-order.md`, `Development-journal-2026-11-21.md`, `AI-role.md`,
`Suggestions.md`, `Module-philosophy.md`, `Runtime-and-startup.md`,
`Diary.md`, `AI-processing.md`, `Timeline.md`, `Machine-concept.md`,
`Idea-notebook.md`, `Todo-dump.md`, `Development-log-2026-11-01-to-11-09.md`,
`Development-notes-2026-11-01.md`, `Dictionary-data-sources.md`,
`Learning.md`, `Note-taking-concept.md` and the historical Rust code snapshot.
The current repository's `notes/ideas/lists/allowed.md` and all other files under
`notes/` were also checked. The older Library documents `Project(1).md`,
`PROJECT(2).md` and `project.md` were reviewed; `project.md` describes the
separate old MACHINE prototype, not the current Librarian architecture.

The older notes archive is retained separately and was not modified by this consolidation;
this file is a consolidated working specification, not a replacement for the source archive.
Empty placeholders and unrelated environment/PC diagnostic notes were not turned into
invented requirements. Repeated statements have been
merged. Where an older proposal conflicts with a newer explicit decision, the newer
decision governs and the older proposal is labelled historical/superseded above.
Personal reflections and unrelated PC/shell diagnostic logs were not converted into
software requirements. Their relevant human-first design rationale has been retained.

