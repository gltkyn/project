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

_Last updated: 2026-12-16_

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
- For a missing or ambiguous piece of user information, ask the user once and wait for
  their response; do not repeatedly prompt while the answer is pending.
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

### Initial scheduling example: incomplete Todos and ghost time

One of the first behaviors to build toward is a rule that finds incomplete Todos,
obtains missing information from the user, and places suitable Todos on the Timeline
using a **ghost time**. "Zero inertia" is not currently a numeric Todo field. A ghost
time is a proposed placement, not a time the user has explicitly pinned or confirmed.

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
- [ ] Notification system and notification panel for ghost Blocks, prompts and reminders #daily-work
- [ ] Ask user at ghost time what they are doing; move ghost to another gap when occupied #daily-work
- [ ] Define the rules that trigger/cadence ghost-time recalculation #daily-work
- [ ] Record actual start/end; early start moves a Block to now and early finish trims unused time #daily-work
- [ ] One-week scheduling horizon and deadline-incoming suggestions #daily-work


## Whole-system pseudocode

This is the agreed system-level flow. **OPEN** marks behavior not yet fully specified.

### 1. Startup

```text
START LIBRARIAN

    set and validate LIBRARY_ROOT
    load library/modules.toml
    load library/rules.toml
    load interpretation rules
    initialize universal ID issuer
    initialize Diary event history
    initialize FIFO queue and processing cursors
    initialize CLOCK from the operating system's local clock

    recover incomplete work:
        inspect events/steps marked PROCESSING
        reconstruct or re-queue what can be safely recreated
        never repeat a completed step
        report work that cannot be recovered

    start browser, terminal and local request interfaces
    start the single FIFO worker

END
```

The Librarian alone reads and writes `library/`. Browser input, terminal commands,
internal organs and rules all go through it.

### 2. Universal input and event

```text
FUNCTION SUBMIT(source, event_name, input):

    validate request
    event_id = LIBRARIAN.NEXT_UNIVERSAL_ID()

    event = {
        id: event_id,
        source: source,
        name: event_name,
        input: input,
        state: PENDING,
        cursor: 0,
        timestamp: CLOCK.NOW()
    }

    append machine-written event record to Diary history
    enqueue event at FIFO tail
    return accepted(event_id)

END
```

An event is a request/disturbance: an interface or organ gives new input to the Librarian.
A user-written Diary line and a machine-written event line are distinct kinds of Diary line.

### 3. Sequential worker

```text
WHILE Librarian is running:

    event = dequeue oldest PENDING event
    if no event: wait and continue

    mark event PROCESSING
    record machine-written processing line

    rules = load matching dispatch rules

    FOR EACH configured rule step, in order:

        mark step PROCESSING
        save processing cursor

        IF step requires interpretation:
            result = INTERPRET(input)
        ELSE IF step names an organ operation:
            result = CALL_ORG(operation, inputs)
        ELSE:
            result = CALL_LIBRARIAN_OPERATION(step)

        validate result

        IF required information is missing:
            invoke question/input organ through Librarian
            wait for user's answer event
            update record and continue dependent work
        ELSE IF result failed:
            create failure report
            record failure
            stop or follow configured failure path
        ELSE:
            store result through Librarian
            mark step COMPLETE
            advance cursor

    END FOR

    mark event COMPLETE
    record machine-written completion line

END WHILE
```

A rule may contain many steps and use many organs. Each step completes before the next
begins. There is no parallel organ execution. The exact loop-detection and failure-path
rules remain **OPEN**; a fixed depth limit must not silently truncate valid user-authored
chains.

### 4. Module registry

```text
modules.toml:
    module name
    purpose
    implementation reference
    operations:
        operation name
        required/optional inputs and types
        output fields and types
        validation rules
        success and failure responses
```

The user writes and maintains these descriptions. Organs return their defined outputs;
only the Librarian coordinates other organs and manages storage.

### 5. Missing-information loop

```text
FUNCTION COMPLETE_REQUIRED_INFORMATION(record):

    result = relevant organ.CHECK_REQUIRED_INFORMATION(record)

    IF no missing fields:
        return record

    ask question/input organ to present missing fields to user
    wait for the user's response through Librarian
    validate answers
    update record through Librarian
    repeat until complete, postponed or cancelled

    return updated record or unresolved state

END
```

The system does not guess missing duration, time, location or other required information.

### 6. Diary and Interpreter

```text
DIARY_INPUT(user_text):
    preserve user-written Diary line
    SUBMIT("browser", "diary:add", user_text)

INTERPRET(text):

    split into sentences
    normalize words and phrases
    identify literal words and multiword expressions
    load local English lexical resources
    apply meaning rules to derive facts

    REPEAT:
        apply rules to current facts
        add only facts not already known
    UNTIL no new facts are produced

    (An implementation safety guard may prevent an accidental endless rule cycle.
     Its exact technical value is an implementation detail, not a user decision.)

    find contradictory facts
    report contradictions to Librarian for user notification

    apply suggestion rules
    fill placeholders from facts
    deduplicate suggestions

    return facts and suggestions

END
```

The Interpreter is a pure transformation: it does not write files or call organs.
Forward chaining ends when a complete pass produces no new facts. An internal safety
guard may prevent accidental endless rule cycles; the user does not need to choose its
technical limit. Multiple facts and suggestions are allowed. If user information is
needed to resolve an ambiguity, ask once and wait for the response. Uncertain future
intentions can produce ghost Blocks.
An explicit command such as `todo add ...` is a direct request: perform it and notify
the user; the user can remove it if mistaken.

### 7. Organs and records

```text
TODO:
    ADD, LIST, INFO, EDIT, REMOVE, MARK_DONE, CHECK_MISSING_INFORMATION
    fields: universal_id, title, information, is_done, tags,
            prerequisites, subtasks, optional duration/time/place/metadata
    tags and is_done are independent
    active removals move to removed collection
    store Todo records separately

DONE:
    ADD(accomplishment, actual_start, actual_end, information)
    LIST, INFO
    store separately from Todo
    allow independent Done records
    link to originating Todo when applicable

DAILY:
    define recurring Todo-like item
    on each due occurrence:
        check not already generated
        create Todo copy in main Todo collection
        assign universal ID and source-occurrence reference

BLOCK:
    universal_id, start, end, layer, information,
    optional Todo/Done/Daily relation,
    placement = GHOST or NORMAL,
    planned/actual state

TIMELINE:
    request Blocks for date/range from Librarian
    display continuous calendar (agenda when zoomed in)
    never read library files or own Block storage
```

A Todo has both completion state and tags. Done is a separate record, and can exist
without a Todo. Daily creates a new Todo copy on each due recurrence. A Todo can be
divided into subtasks and can wait for prerequisites; strict tree versus general
dependency graph remains **OPEN**.

### 8. Ghost scheduling

```text
SCHEDULE:

    horizon = next 7 days
    get open Todos and relevant Blocks through Librarian

    FOR EACH Todo, one at a time:

        check required scheduling information
        if duration/location/etc. missing:
            run missing-information loop

        find earliest compatible gap not occupied on relevant layer
        if no gap:
            leave Todo unscheduled
        else:
            create GHOST Block through Librarian
            display it on Timeline
            notify user

    END FOR

    apply deadline-incoming rule:
        identify approaching deadlines
        suggest moving relevant Todos earlier

END
```

The phrase "zero inertia" is not currently a numeric Todo field. The clarified goal is
to find incomplete Todos, obtain their missing information from the user, and schedule
them when possible. Basic scheduling fills gaps sequentially. A missing duration is
asked from the user, never guessed.

Ghosts wander until validated or removed. The user may validate, move, postpone or remove
one. The Librarian places a ghost in a suitable gap. If that gap becomes occupied, the
Librarian decides when and where to move it to another suitable gap; there is no separate
fixed recalculation timetable. At its scheduled time the notification system asks what
the user is doing. If busy, the ghost moves to another suitable gap.

### 9. Actual time and completion

```text
WHEN planned activity starts early:
    move Block to immediately after NOW
    record actual start

WHEN activity finishes early:
    trim unused trailing part of Block
    record actual end

WHEN ghost time approaches/arrives:
    notify user and ask what they are doing

IF user confirms proposed activity:
    convert ghost to normal/validated Block
ELSE:
    move ghost to next suitable gap

WHEN user confirms completion:
    create/update Done record with actual times
    set Todo.is_done when a Todo exists
    update Timeline through Librarian
    record operations in Diary history

END
```

Elapsed scheduled time is never proof of completion.

### 10. Timeline layers, conflicts and flexible Blocks

The first layers are activity/occupation and location. Other layers remain **OPEN**.
Different layers may overlap (for example, "studying" and "in library"). Competing
activities on the same layer require a question to the user; the system does not choose.

Future Blocks are intended to be flexible: a large new Block may cause suitable future
Blocks to move or stretch. Later Habit rules may allow a good-habit Block to override a
bad-habit Block. The movement, pinning and priority rules remain **OPEN**.

### 11. Notifications, failure and recovery

- Notifications cover ghost Blocks, approaching activities, questions and contradictions.
- A notification panel is intended; its visual design is postponed.
- Contextual reminders may use explicit rules and recorded context; memory-support rules
  are not yet designed.
- A failed operation produces a report; failures are not silent.
- Every event and step has a processing state/cursor. On restart, incomplete work is
  reconstructed or requeued; completed steps are not duplicated.
- Removal takes a record out of active lists and moves it to a removed collection.
- Diagnostic logs do not contain raw user text.

### 12. Clock

The Clock returns local date/time from the operating system's system clock and timezone.
The app makes no external network requests. OS clock accuracy and synchronization are
the operating system's responsibility.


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
- [ ] Timeline TUI (a terminal view that puts blocks on a line)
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

Dropped for good: the per-path lock, themes, export as JSON and Markdown.
