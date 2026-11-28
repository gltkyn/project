#project

This is a life manager 
- personal
- safety-first
- offline
- no data leaving the device.

It holds your 
- diary
- todos 
- done list
- daily routine 
- timeline 
data (diary, tasks, notes, schedules, AI conversations)

Modules 
- have their local data
  - and there is a global data of main ai.

A local AI 
- processes users inputs
- organizes tasks
> Then chooses what matters. I am not sure how this will be done.

It 
- only suggests changes 
- Owns every automatic process.

> Personal use only. Arch Linux + i3wm. Written in Rust.

---

blocks.rs should take info(todos) from todo.rs and produce blocks(a data type) The timeline( and agenda and calendar. They all the same thing with different timescope.) takes blocks inside. Ai know everything. The yzd is a deamon. Ai lives there. Yzd also hosts a diary inputter. Librarian is the file/data manager. 

---

- **Todo lists can be scary.** 
Most of them show every todo at once. 
All of them are disliked by homan conscionce
Make the ai add them to timeline as suggestions

The project is intended to support personal well-being
and a more deliberate use of time
While cursing the modern life of the low beings.

It is a tool for finding order in a scrambled mind 
not for turning a person into a machine 
>The goal is: to help the user reach a point where the app is no longer needed.

### Core idea: one continuous timeline
- **Past** holds what was *done*: diary entries, finished todos, habits kept.
- **Future** holds what is *to do*: todos, daily recurring items, planned blocks.
- **Now** is the boundary between them.

Every module is a different view onto that timeline. 
The timeline is intended to account for the day without unaccounted gaps: sleep, work and other activities belong in it. 

A dictionary or encyclopedia to store all the ideas of the user.

One thing is done. at a time.
You can listen to songs while cleaning the kitchen yes.
But multitasking is a lie. A recent one at it.
You have eighter cleaned the kitchen or listened the music. 


| | Milestone | Target date | Exit criteria |
|---|---|---|---|
| M0 | Idea | Done | The idea is ready on my mind. |
| M1 | Schmeatics | Done | The basics are laid out on paper. |
| M1 | Skeleton. | --- | with its bugs and holes and todos the project is **shaped** on code. |
| M2 | V0.1.0 | --- | App is usable. |
| M3 | No bugs. | --- | --- |
| M4 | --- | --- | --- |


### M0: Idea 
> While most of the project is ready on my mind 
> there is a need for completing and deciding the mechanics of this project.
> The system within is so complex it is hard to manage.


### M1: Schmeatics
- [ ]  
- [ ]
- [ ]
- [ ]
- [ ]
- [ ]



| ID  | Functional Requirement | Acceptance criteria |
|---|---|---|
| FR0 | Can read and write to file. | --- |
| FR1 | | |
| FR2 | | |
| FR3 | | |
| FR4 | | |
| FR5 | | |



> this is where i am. 
> from here on out the text is not mine. 
> The ai suggested these.


| Milestone | Target date | Exit criteria |
|---|---|---|
| M0 Foundation | ___ | FR-1–FR-4 pass; records are encrypted from the first event |
| M1 Capture & diary | ___ | FR-5–FR-10 pass; diary works in TUI and web from the same store |
| M2 Timeline | ___ | FR-11–FR-14 and FR-22 pass (template briefing) |
| M3 Local AI | ___ | FR-18–FR-21 pass; retrieval over your writing works; AI parse accuracy target met |
| M4 Memory & search | ___ | FR-15–FR-17 and FR-25 pass |
| M5 Polish | ___ | FR-23, FR-24, FR-26 and FR-27 pass; settings and themes done |

**M0: Foundation**
- [x] Repo scaffold (cargo, git)
- [x] Central store at `~/YZ`
- [x] `Entry` trait, generic `Store<T>`, `Module` trait
- [ ] Shared `history.jsonl` event log + foreground view
- [ ] Encrypted record format (ADR-014). Moved here from M5, because adding encryption later would mean migrating the whole log.

**M1: Capture & diary**
- [x] Axum diary web frontend (working)
- [ ] Axum diary turned into a Life-OS module (`html` module + input `main`)
- [ ] Diary in the ratatui TUI
- [ ] Todo CRUD with tags, groups, projects
- [ ] Quick capture with the rule-based parser

**M2: Timeline**
- [ ] Hour-by-hour day view + week view
- [ ] Daily tab
- [ ] Cubes tab + draggable blocks
- [ ] Daily briefing (template-based)

**M3: Local AI**
- [ ] Provider trait + `NullProvider`
- [ ] Ollama provider first, then llama.cpp
- [ ] Prompt templates + token budget + confidence
- [ ] NL parsing + prioritization suggestions with yes/no confirmation
- [ ] Retrieval over your own writing (training phase 1)
- [ ] AI-written daily briefing

**M4: Memory & search**
- [ ] Done list + habit maker/quitter
- [ ] Notes
- [ ] Systemwide tags + fzf search
- [ ] JSON / Markdown export

**M5: Polish**
- [ ] Settings + theme selector
- [ ] Blackbox isolation, beyond encryption
- [ ] Model download helper
- [ ] Packaging (PKGBUILD)
- [ ] Diagnostics tab
- [ ] Black cube shimeji companion


## Dictionary

| Word | Meaning |
|---|---|
| **Local-first** | All processing, storage and inference happen on the PC. |
| **One data store** | A single central store at `~/dortyuzlu`, shared by the TUI, the HTML page and every other app. |
| **Nothing is forgotten** | Every action goes into an append-only history. The user sees a clean view, while the AI can see everything. |
| **AI suggests, user decides** | The AI never applies changes itself. It asks before every step, and the user answers yes or no. |
| **Graceful degradation** | The app is usable without the AI. The AI enhances it but never gates it. |
| **Not overwhelming** | Never show every todo at once. Tags and groups decide what appears. |
| **Shared code, not copy-paste** | Every tab reuses the same traits and store, so adding a new part is easy. |
| **Private by default** | Data is encrypted at rest and blackboxed from the OS and other apps. There is no telemetry and no network calls unless explicitly opted in. |
| **User-owned data** | Plain, exportable formats (JSONL store, JSON/Markdown export). |
| **Fast & lightweight** | The UI responds instantly and never waits on the model. |
| **Human first** | The system supports the user's life; it does not replace feeling with calculation or treat the user as a machine. |
| **One thing at a time** | The timeline does not support doing two things simultaneously. |
| **Convenience is a signal** | Privacy and access should be deliberate; things not meant to be taken casually should not be made effortless to take. |


## 5. Environment

| | |
|---|---|
| OS | Arch Linux |
| Window manager | i3wm (X11) |
| Editor | Neovim |
| Language | Rust |
| TUI | ratatui |
| Web frontend | axum (existing diary) |
| Search | fzf-based, systemwide |
| VCS | git |



## 6. Hardware

### 6.1 Target machine — Huawei D 16
This space is for platform specs.
Not a problem yet.
Our app does not require gigs of ram or cpu.
yet.

### 6.2 What the AI needs

| Use | Needs (estimates) |
|---|---|
| 3B model, Q4 GGUF, inference | ~1.8 GB on disk, ~2–3 GB RAM. CPU works; AVX2 recommended. |
| 7B model, Q4 GGUF, inference | ~4–5 GB on disk, ~5–6 GB RAM. A GPU helps a lot. |
| Retrieval over your own writing | Any machine. A small local embedding model and an index of a few hundred MB at most. |
| LoRA fine-tune of a 3B model | Realistically a GPU with ~6–8 GB VRAM. CPU-only is possible but very slow. |

The model choice (ADR-010) and the training method (ADR-015) depend on the numbers in 6.1.

## 7. Scope

### In scope
Everything in §8, built milestone by milestone (§23). The v1 cut line is defined in §23.

## 8. Modules & features 

| Module | Description |
|---|---|
| **Quick capture** | A single input line where natural language is parsed into structured fields ("call the dentist friday at 3"). The rule-based parser works without the AI. |
| **Diary** | The main input path: free-text diary entries. Each entered line is timestamped and retained. It already works as an axum web app, and the same functionality is coming to the TUI. |
| **Notes** | Markdown notes, standalone or linked to tasks. Better note-taking is one of the project's core ideas. |
| **Todo** | Tags, groups (§8.1), projects, priorities, due dates, subtasks and dependencies on other todos. A review flow lets the user go through items and change their metadata. The tab never shows everything at once. |
| **Done** | Accomplishments and completed items, including habit tracking and counts for things the user is trying to reduce or quit. |
| **Habits** | Habit maker *and* habit quitter tracker. |
| **Daily** | A separate tab for recurring daily items and routines that welcome the day (e.g. sleeping, school on weekdays, chores and opening rituals). |
| **Calendar / Timeline** | A visible account of the user's time, plans and accomplishments: an hour-by-hour view of the day, plus a week view. |
| **Cubes** | Todos shown as "cubes" that can be placed onto the timeline. |
| **Blocks** | Reusable time-block templates (e.g. guitar practice for 20 minutes or one hour) that can be placed on the timeline; moving one reschedules it. |
| **Daily briefing** | A morning summary of today's items, overdue items and suggested focus. It is template-based without the AI and AI-written with it. |
| **Smart prioritization** | The AI suggests an order by urgency, effort and stated goals, and the user accepts or rejects it. |
| **Dictionary** | Part of the todo/dictionary/fuzzy-finder group and uses the same shared store. |
| **Search** | Systemwide fzf-based fuzzy search across everything. |
| **Tags** | Systemwide tagging, shared by all modules. |
| **Export** | Everything can be exported as JSON or Markdown. |
| **Settings** | Theme selector, model selection, model path, inference parameters and data location. |
| **Diagnostics** | A local-only status panel (§18). |

### 8.1 Todo groups

- **Easily done**
- **Needs daily work**
- **Resurfaces every day**
- **Secondary**
- **Serotonin** (feel-good items)

### 8.2 Onboarding

The initial intake uses two prompts to seed an ordinary-day timeline:

1. Describe a normal day: wake time, meals, and how workdays differ from days off.
2. What would you change about it?

## 9. Functional requirements

| ID | Requirement | Acceptance criteria |
|---|---|---|
| **Store & log** | | |
| FR-1 | Every change in any module is appended to `history.jsonl` as an event with a unique id, timestamp and schema version. | After any add/edit/rm/done, the log has exactly one new line per action and no existing line has changed. |
| FR-2 | The foreground view is derived from the log, with removed items hidden. | A removed todo disappears from every tab but is still in the log. |
| FR-3 | Replaying the log is deterministic. | Deleting the snapshot and replaying gives an identical foreground view. |
| FR-4 | All frontends share one store. | An entry added in the web page appears in the TUI on its next refresh. |
| **Capture** | | |
| FR-5 | A task can be captured in one line of natural language. | `call dentist friday 15:00` becomes a task due next Friday at 15:00, with no model loaded. |
| FR-6 | Parsed fields can be edited before saving. | Every field can be changed before confirming. |
| **Todo** | | |
| FR-7 | Each todo has one group and any number of tags. | The todo tab filters by group and by tag. |
| FR-8 | The todo tab never shows all todos by default. | The default view shows one group, or at most N items (N configurable). |
| FR-9 | Marking a todo done moves it to the past side of the timeline. | A `Done` event with a timestamp is logged and the item appears in the Done list. |
| **Diary** | | |
| FR-10 | Diary entries can be written in the TUI and the web page, with each entered line retained separately and timestamped. | The same entry is visible in both, and each entered line is preserved as a separately timestamped entry. |
| **Daily & timeline** | | |
| FR-11 | Daily items recur by rule. | A weekday item appears Monday to Friday only. |
| FR-12 | There is an hour-by-hour day view with a "now" marker. | The marker matches the system clock to within one minute. |
| FR-13 | Cubes can be placed onto the timeline as blocks. | Placing a cube creates a `Block` linked to its task. |
| FR-14 | Blocks can be dragged to reschedule them. | Moving a block logs an `Edit` event with the new start and end. |
| **Habits** | | |
| FR-15 | Habits can be made or quit, with check-ins over time. | Each check-in is an event, and the habit's history is computed from the log. |
| **Search & tags** | | |
| FR-16 | Tags are systemwide. | A tag created in one module can be selected in every module. |
| FR-17 | fzf search covers every module. | Results come from diary, todo, notes and dictionary, and no decrypted text is written to disk. |
| **AI** | | |
| FR-18 | The AI never writes without a yes. | No AI-originated change exists without a matching `AiAnswered { yes }` event. |
| FR-19 | Every suggestion and answer is logged. | Each suggestion has an `AiSuggested` and an `AiAnswered` event. |
| FR-20 | The app works with no model. | With `NullProvider`, every non-AI feature works and capture still parses. |
| FR-21 | Prompts stay within the token budget. | No prompt exceeds the configured budget (§13.3). |
| **Briefing** | | |
| FR-22 | A daily briefing appears on the first open of the day. | It shows today's items, overdue items and a suggested focus. |
| **Shimeji** | | |
| FR-23 | Clicking the cube opens the TUI. | One click focuses a TUI window within 1 s. |
| FR-24 | The cube stays off a window it was dragged away from. | After being dragged off a window, it doesn't return to that window this session. |
| **Export** | | |
| FR-25 | Data can be exported to JSON and Markdown. | The export contains every foreground item, and a JSON export re-imports to an identical view. |
| **Security** | | |
| FR-26 | Data is encrypted at rest. | Grepping `~/dortyuzlu` finds no readable personal text. |
| FR-27 | There is no network egress. | A full day of monitored use shows no non-loopback traffic. |

## 10. Non-goals per feature

| Feature | Does **not** (v1) |
|---|---|
| Quick capture | Take voice input |
| Todo | Show every todo at once; share or assign todos to other people |
| Diary | Share or publish entries anywhere |
| Timeline | Sync with external calendars (Google, CalDAV…) |
| Daily briefing | Send notifications; run on a schedule (it appears on open) |
| Habits | Send reminders |
| AI | Write anything without a yes; call any cloud model; chat emotionally or act as a companion |
| Shimeji | Show emotional responses; behave like a pet |
| Search | Search the web |
| Export | Back up automatically to any cloud |
| Web page | Accept connections from other machines |

## 11. Architecture

```
┌──────────────────────────────────────────────────┐
│                    Frontends                     │
│  ratatui TUI · axum HTML page · cube shimeji ·   │
│  CLI tools (e.g. timeline-cli)                   │
└────────────────────────┬─────────────────────────┘
                         │
┌────────────────────────▼─────────────────────────┐
│                 App core (Rust)                  │
│  Entry trait · Store<T> · Module trait           │
│  Task service · Scheduler · NL parser            │
│  Briefing generator · Search · Tags · Crypto     │
└───────────┬──────────────────────────┬───────────┘
            │                          │
┌───────────▼────────────┐ ┌───────────▼───────────┐
│  ~/dortyuzlu (encrypted)│ │   Local AI runtime    │
│  history.jsonl          │ │   Provider trait:     │
│  snapshot (cache)       │ │   llama.cpp / Ollama /│
│                         │ │   Null (rule-based)   │
└─────────────────────────┘ └───────────────────────┘
```

### 11.1 Data store: `~/dortyuzlu`

```
~/dortyuzlu/
├── history.jsonl    # append-only event log, one encrypted record per line
├── snapshot.bin     # optional cache of the foreground view, rebuildable from the log
├── exports/         # JSON / Markdown exports
└── backups/         # automatic copy taken before every upgrade (§19)
```

### 11.2 Two layers of data

| Layer | Purpose | Behaviour |
|---|---|---|
| **Background log** (`history.jsonl`) | Full memory of everything, for the built-in AI | Append-only. Every event (add, rm, done and any other action) is recorded with its own id. All modules share it. |
| **Foreground view** | What the user sees | Derived from the log, with removed items hidden. |

### 11.3 Shared building blocks

- **`Entry` trait**: the common interface for anything stored (todo, diary entry, note, done item, habit, block, dictionary word…).
- **Generic `Store<T>`**: one storage implementation reused for every entry type.
- **`Module` trait**: one per part or tab, so the TUI hosts every module the same way.
- **One event log**: `history.jsonl`, shared by all modules.
- More shared traits will be added over time so no tab is rewritten from scratch.

### 11.4 Frontends

- **TUI (ratatui)**: the main interface. It is keyboard-first.
- **HTML page (axum)**: the existing diary, split into an `html` module for rendering and a `main` for input processing. The diary `main.rs` becomes a Life-OS module. It binds to `127.0.0.1` only.
- **Cube shimeji**: the desktop companion that opens the TUI (§15).
- **CLI tools**: small tools that read the same store and can be piped together.

### 11.5 Responsibility-oriented internal modules

Internal code modules are not divided by screen tabs. A module hides a decision that may change; the boundary is chosen by responsibility, not by the visible interface. Feature tabs are views over shared data and services.

The working module breakdown is:

| Module | Hides / responsibility | Exposes | Must not know |
|---|---|---|---|
| `clock` | Clock library, date and time formats, overnight spans | `today`, `parse_date`, `minutes_of`, `clock`, `span_on`, `parse_when`, `day_heading` | Todos, the UI |
| `storage` | Data location, file format, atomic saves, non-reused IDs and corrupt-file recovery | `Entry`, `Store<T>`, `Shared<T>`, `share`, `data_path` | What an entry means |
| `history` | Event-log format | `Logger`, `LogEvent`, `Kind` | Why an event was logged |
| `text` | Tags, `@group`, openers, intents, title matching and fuzzy matching | `split_text`, `join_text`, `hashtags`, `parse_intents`, `parse_timetable`, `pick_title`, `habit_score`, `fuzzy_score`, `Intent` | Stores, the UI, the AI |
| `kit` | Generic module/tab mechanics: lenses, views, add/edit/delete and search | `Module`, `Record`, `ListModule`, `Row`, `Action`, `Request` | The terminal |
| `things/` | Rules for each kind of thing, such as streaks, groups and overnight events | `Todo`, `Habit`, `Daily`, `CalEvent`, `Page`, `DiaryLine` | The UI, the AI |
| `ai/` | How suggestions are made, stored, presented for approval and withdrawn | `AiModule`, `protocol`, `curator`, `companion` | Tab key bindings |
| `views/` | Non-list views | `CalendarModule`, `SettingsModule` | The terminal |
| `hub` | Module wiring, ticks, routing approved requests and cross-tab search | `Hub::new`, `tick`, `flush`, `search`, `add_to` | The terminal |
| `inbox` | Browser panel file protocol | `check_inbox` | The terminal |
| `tui` | ratatui and crossterm drawing, keys and run loop | `run` | File formats and domain rules |
| `main.rs` | Startup only | `main` | Everything else |

The intended dependency direction is downward only:

```text
main -> tui, inbox -> hub -> ai, views -> things -> kit -> text, history, storage, clock
```

The modules `clock`, `storage`, `history` and `text` are independent of the application. Only `tui` should depend on ratatui or crossterm. The tools should do one thing, exchange information and work together; text streams are the common interface. The AI operates at the orchestration level and can pipe tools together.

### 11.6 Module boundaries to preserve

- `kit` should use its own small colour enum; the TUI translates it to ratatui colours.
- `text` should stay domain-agnostic: `Intent` carries plain strings, and habit selection belongs in the AI curator.
- Approved AI actions should be operations on things (mark done, add todo, count a habit, add an event), not simulated key presses on tabs.
- An approved operation must not be lost because a tab is switched off.
- The AI companion must not write to the diary by itself; this would conflict with the rule that the AI only suggests.
- The module list should have one source of truth rather than being repeated in settings and app wiring.

## 12. Data model

### 12.1 Events

```rust
struct Event {
    v: u16,                   // schema version (§19)
    id: Id,                   // ULID: unique and sortable by time
    ts: DateTime,
    kind: EventKind,
    module: ModuleName,
    entry_id: Id,
    payload: serde_json::Value,
}

enum EventKind {
    Add, Edit, Remove, Done, Undone,
    CheckIn,                  // habits
    Place, Move,              // cubes/blocks on the timeline
    AiSuggested,              // payload: Suggestion
    AiAnswered,               // payload: { suggestion_id, answer: Yes | No }
}
```

### 12.2 Entries

```rust
struct Task {
    id: Id,
    title: String,
    notes: Option<String>,
    project: Option<Id>,
    tags: Vec<Tag>,
    group: TodoGroup,         // EasilyDone, DailyWork, Resurfaces, Secondary, Serotonin
    priority: Priority,       // Low, Med, High
    due: Option<DateTime>,
    recurrence: Option<Recurrence>,
    parent: Option<Id>,       // subtasks
    blocked_by: Option<Id>,   // another todo that must be done first
    status: Status,           // Open, Done, Archived
    created: DateTime,
    updated: DateTime,
}

enum Recurrence {
    Daily,
    Weekdays,
    Weekly(Vec<Weekday>),
    EveryNDays(u16),
    Monthly(u8),              // day of month
}

struct DiaryEntry { id, ts, body, tags }
struct Note       { id, title: Option<String>, body /* markdown */, task: Option<Id>, tags, created, updated }
struct Habit      { id, name, kind /* Make | Quit */, tags }
struct DailyItem  { id, name, recurrence: Recurrence, block: Option<TimeRange> }
struct Block      { id, start, end, label, task: Option<Id> }   // a cube placed on the timeline
struct Word       { id, term, meaning, tags }                   // dictionary
struct Project    { id, name, color, archived }
struct Setting    { key, value }

struct Suggestion {
    id: Id,
    provider: String,         // llama.cpp | ollama | null
    model: String,
    prompt_version: String,   // e.g. "parse.v1"
    confidence: f32,          // 0.0–1.0 (§13.4)
    proposal: Vec<Event>,     // what would be written on "yes"
}

// Only needed if notifications are ever added (non-goal in v1)
struct Reminder { id, task: Id, at: DateTime }
```

### 12.3 Soft delete & audit

- **There is no hard delete.** Removing something is just a `Remove` event, and the foreground view hides it.
- **`history.jsonl` is the audit log.** AI suggestions and your yes/no answers are events too, so there is no separate parse log. This also becomes training data (§14).

### 12.4 Indexes

There is no database. On startup the log is replayed into in-memory indexes:

| Index | Structure |
|---|---|
| By id | `HashMap<Id, Entry>` |
| By tag | `HashMap<Tag, Vec<Id>>` |
| By due date / time | `BTreeMap<DateTime, Vec<Id>>` |
| By todo group | `HashMap<TodoGroup, Vec<Id>>` |

`snapshot.bin` caches the result so startup stays fast as the log grows. There is no full-text index in v1 (ADR-013).

## 13. AI integration

### 13.1 Providers

- **Provider trait:** `parse(text)`, `prioritize(tasks, context)`, `brief(tasks, date)`, `summarize(notes)`.
- **Implementations:** `LlamaCppProvider`, `OllamaProvider`, and `NullProvider` as the rule-based fallback.
- **Output:** The model returns structured JSON that is checked against a schema, with a retry/repair loop of at most 2 retries before falling back to `NullProvider`.

### 13.2 Prompt templates

Prompts live in versioned files, and each `AiSuggested` event records which version produced it:

```
prompts/
├── parse.v1.md
├── prioritize.v1.md
├── brief.v1.md
└── summarize.v1.md
```

Sketch of `parse.v1.md`:

```
You turn one line of the user's text into a task.
Reply with JSON only, matching this schema: {schema}
Today is {date}, {weekday}. Timezone: {tz}.
Known tags: {tags}. Known projects: {projects}.
Text: {input}
```

### 13.3 Token budget

These are starting values, to be tuned after benchmarking on the laptop:

| Part | Budget |
|---|---|
| System prompt + template | ≤ 1k tokens |
| Context slice (today, overdue, top N recent) | ≤ 6k tokens |
| Output | ≤ 1k tokens |
| **Total per call** | **≤ 8k tokens** (well under the model's context window, to keep CPU inference fast) |

The AI can read the whole `history.jsonl`, but each prompt only gets a selected slice. It never receives the whole store.

### 13.4 Confidence

A model's self-reported confidence is unreliable, so confidence is computed instead:

- **Schema-valid on the first try** gives +0.4.
- **Agreement with the rule-based parser** on dates and times gives +0.4.
- **Known tags and projects only** (nothing invented) gives +0.2.

What the app does with each score:

| Score | Behaviour |
|---|---|
| < 0.5 | The suggestion is not shown; it is logged only. |
| 0.5 – 0.8 | It is shown with the uncertain fields highlighted for editing. |
| ≥ 0.8 | It is shown normally. |

**Every suggestion still needs a yes.**

### 13.5 Model management

- The app itself never downloads anything. Models come from a file you got yourself.
- `life-os model add <file.gguf>` records the file's SHA-256 and license, then stores it in `~/.local/share/life-os/models/`.
- Each model's checksum is verified on every load, and a mismatch is refused.
- The M5 "download helper" only prints the download command and the expected checksum.

### 13.6 Guardrails

- All AI output is validated before anything is written.
- The AI asks before every step, and the user answers yes or no.
- It suggests todos, done items and timeline changes, and never applies them itself.

### 13.7 Role and suggestions

The AI takes the burden of manually managing the app's modules. It is the listener and suggester over the tools, not an enforcer. It can suggest:

- Revisiting saved notes, bookmarks and things the user meant to read or do.
- Grouping and reviewing a large todo list so it becomes easier to work through.
- Writing about worries or problems in the diary.
- Adding accomplishments mentioned in the diary to the Done list.
- Looking at how the day was spent, comparing it with the time available, and proposing changes to the day or timeline.

A suggestion may be refused. If the reason for a suggestion has gone away, the suggestion is withdrawn rather than acted on.

The earlier runtime direction is for the AI to start with the PC and remain available, prioritising fast response and low CPU use. Work may be rescheduled to a more convenient time so the system feels ready without consuming unnecessary resources.

## 14. Training the AI on your writing

### 14.1 Data

The training data comes from four places, all read from `history.jsonl`:

- Diary entries
- Notes
- Done items
- Your yes/no answers to AI suggestions, which show what you actually accept

### 14.2 Phases

| Phase | Method | Hardware | When |
|---|---|---|---|
| 1. Retrieval | A local embedding model indexes your writing, and relevant entries are pulled into each prompt. The base model is unchanged. | Any | M3 |
| 2. Fine-tune | LoRA on the base model, trained on your writing plus your accepted/rejected suggestions. | GPU (§6.2) | Once there is enough data and the hardware allows it |

### 14.3 Rules

- **Training runs locally**, started by a manual command (`life-os train`) and never automatically.
- **Training data and adapters stay encrypted** like the rest of the store.
- **Evaluation:** Each new adapter is tested on held-out past decisions. It is kept only if it predicts your yes/no answers better than the previous one.

## 15. Desktop companion (shimeji)

- A **black cube** that idles and bounces on screen.
- **Clicking it opens the TUI.**
- Once dragged away from a window, it **stays off that window**.
- It can sit **above or behind** windows, or **leave the screen**.
- It has **no emotional responses**. It's a tool, not a pet.

The separate **octahedron-shimeji** library (winit + wgpu, a clickable wandering window using i3 window rules) can be the base for it.

## 16. Security model

### 16.1 Threat model

| Protects against | Does **not** protect against |
|---|---|
| Other apps or users on the machine reading the data | Malware or root running as you while the app is unlocked |
| A lost or stolen laptop | Someone who knows your passphrase |
| Personal data leaving the device | A model file that was malicious before you added it |

### 16.2 Controls

| Area | Control |
|---|---|
| **Encryption at rest** | Proposed (ADR-014): passphrase → Argon2id → key; each log record is encrypted on its own with XChaCha20-Poly1305, so the file stays JSONL and append-only. |
| **Key handling** | Asked for at start; kept only in memory; zeroized when the app locks or quits; optional idle lock. |
| **File permissions** | `~/dortyuzlu` is `700` and every file in it is `600`. |
| **Blackbox isolation** | v1: same Linux user + encryption + permissions. Later option: a dedicated Linux user that owns the store (ADR-016). |
| **No network egress (app)** | The app has no HTTP client. `cargo deny` bans client crates (reqwest, ureq…) so one can't slip in. |
| **No network egress (AI runtime)** | llama.cpp runs in-process. If Ollama is used, it runs as its own user and an nftables rule drops its non-loopback traffic. |
| **Web page** | Binds to `127.0.0.1` only and requires a per-session token, since any local process can reach localhost. |
| **Search** | The app decrypts in memory and pipes to fzf over stdin, so nothing decrypted is written to disk. |
| **Model integrity** | SHA-256 is checked on every load (§13.5). |
| **Logs** | Logs contain ids and errors only, never entry text (§18). |o

## 17. Configuration & environment

| What | Where |
|---|---|
| Config file | `~/.config/life-os/config.toml` |
| Data | `~/dortyuzlu` (deliberately outside XDG paths) |
| Models | `~/.local/share/life-os/models/` |
| Logs | `~/.local/state/life-os/` |

Environment variables override the config file:

| Variable | Purpose |
|---|---|
| `LIFEOS_DATA_DIR` | Use another data directory (e.g. dev data) |
| `LIFEOS_CONFIG` | Use another config file |
| `LIFEOS_MODEL` | Use another model file |
| `LIFEOS_LOG` | Log level (`error`, `warn`, `info`, `debug`) |

Config sketch:

```toml
[ui]
theme = "default"
todo_default_view = "group"   # or "limit"
todo_limit = 10

[ai]
provider = "llamacpp"         # llamacpp | ollama | null
model = "qwen2.5-3b-instruct-q4_k_m.gguf"
token_budget = 8000
show_threshold = 0.5

[security]
idle_lock_minutes = 30
```

## 18. Observability (local only)

- **Logs** are written with `tracing` to `~/.local/state/life-os/life-os.log`. They rotate daily and the last 7 are kept.
- **Log contents** are ids, timings and errors only, never entry text.
- **Diagnostics tab** shows:
  - store size and event count
  - last replay time
  - loaded model and provider
  - average inference time
  - last error
- **There is no remote reporting**, ever.

## 19. Migration & upgrade

- **Every event line carries a schema version** (`v`).
- **The log is never rewritten in place.** Old events are upgraded at read time by "upcaster" functions (v1 → v2 → …).
- **Before an upgrade**, the app automatically copies `history.jsonl` into `backups/` and writes a JSON export.
- **`snapshot.bin` is throwaway.** After an upgrade it is deleted and rebuilt from the log.
- **Config changes** use a `config_version` key with the same upcaster approach.

## 20. Testing strategy

| Layer | How |
|---|---|
| Rule-based parser | Unit tests plus a file of your own real capture sentences with their expected results |
| AI output | Golden files: saved model outputs checked against the schema; tests run against them without a live model |
| Log replay | The same fixture log must always produce the same foreground view (FR-3) |
| Migration | Fixture logs for every past schema version must still replay correctly |
| TUI | ratatui `TestBackend` + `insta` snapshot tests per tab |
| Web page | axum handler tests |
| Crypto | Encrypt → decrypt round trips; a wrong passphrase fails cleanly; a corrupted record is detected |
| Crash safety | Kill mid-write; on replay a truncated last line is ignored and nothing else is lost |
| Before every commit | `cargo fmt`, `cargo clippy`, `cargo test`, `cargo deny check` |

## 21. Dependencies & licenses

> Licenses as far as I know. Check with `cargo deny check licenses` or `cargo license`.

## 22. Success metrics & definition of done

**v1 is done when** (targets — adjust):

| Metric | Target |
|---|---|
| Daily use | I use Life-OS every day for 14 days without opening another todo or diary app |
| Capture speed | From pressing the capture key to a saved task in ≤ 5 s |
| Rule-based parse accuracy | ≥ 90 % on my own test set of 50 sentences |
| AI parse accuracy | ≥ 95 % on the same set |
| Data safety | Zero lost events; every event is fsynced before the UI confirms it |
| Startup | < 2 s cold start, not counting model load |
| Privacy | FR-26 and FR-27 pass |

**Tracked, no target:**

- AI suggestion acceptance rate (yes / total)
- How many todos are visible on the default view


## 24. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Model too slow on the laptop | Small quantized default model, async + streaming, and the rule-based fallback |
| NL parse errors | Yes/no confirmation before every write; parsed fields stay editable |
| Lost passphrase | No recovery by design. Keep a written backup of the passphrase somewhere safe. |
| Crash while writing the log | fsync before confirming; a truncated last line is ignored on replay |
| Log grows large over the years | Snapshot cache; if ever needed, split the log by year (readable as one log) |
| Not enough of your writing to fine-tune | Use retrieval first; fine-tune only once enough data exists |
| Laptop can't fine-tune | Stay on retrieval only |
| Model licensing | User-supplied models; record each model's license (§21) |
| Scope creep (calendar sync etc.) | The out-of-scope list and per-feature non-goals; the `Module` trait lets new parts plug in later |

## 25. Decision log

Longer write-ups can go in `docs/adr/NNN-title.md`.

| ID | Recorded | Decision | Status | Rationale |
|---|---|---|---|---|
| ADR-001 | 2026-11-25 | Rust as the language | Accepted | Your language of choice; one language for core, TUI and web |
| ADR-002 | 2026-11-25 | ratatui TUI as the main interface, not Tauri/Electron | Accepted | Fits a terminal + i3 workflow; keyboard-first; small and fast |
| ADR-003 | 2026-11-25 | Arch Linux only | Accepted | Personal tool on one machine; no cross-platform cost |
| ADR-004 | 2026-11-25 | Append-only `history.jsonl` + foreground view, not SQLite | Accepted | Nothing is forgotten; the AI sees everything; plain text you own |
| ADR-005 | 2026-11-25 | One central store at `~/dortyuzlu` for every frontend | Accepted | TUI, web page and CLI tools see the same data |
| ADR-006 | 2026-11-25 | Shared `Entry` / `Store<T>` / `Module` traits | Accepted | New parts are easy to add; no per-tab rewrites |
| ADR-007 | 2026-11-25 | A local AI trained on your own writing; no commercial AI | Accepted | Privacy; it should know how you write |
| ADR-008 | 2026-11-25 | The AI asks yes/no before every step | Accepted | You stay in control; every answer becomes training data |
| ADR-009 | 2026-11-25 | Keep the axum diary, split into `html` module + input `main` | Accepted | Reuses working code |
| ADR-010 | 2026-11-25 | Base model | **Open** | Depends on the laptop's RAM/GPU (§6.1). Candidate: Qwen2.5-3B-Instruct Q4 (non-commercial license). |
| ADR-011 | 2026-11-25 | Recurrence uses simple presets (daily, weekdays, weekly, every N days, monthly), not full RRule | Proposed | Covers the Daily tab; the presets can map to RRule later |
| ADR-012 | 2026-11-25 | The briefing is pulled on the first open of the day, not pushed | Proposed | No notifications in v1; no scheduler needed |
| ADR-013 | 2026-11-25 | Search uses fzf over an in-memory decrypted stream; no full-text index in v1 | Proposed | Encrypted files can't be grepped; add an index only if search gets slow |
| ADR-014 | 2026-11-25 | Encryption: passphrase → Argon2id → per-record XChaCha20-Poly1305 | Proposed | Keeps the log append-only JSONL; decided in M0 to avoid a later migration |
| ADR-015 | 2026-11-25 | Training: retrieval first, LoRA fine-tune later | Proposed | Works on any hardware now; fine-tuning waits for data and a GPU |
| ADR-016 | 2026-11-25 | Blackbox: same user + encryption in v1; dedicated Linux user later | Proposed | Simple first; stronger isolation once everything works |

## 26. Release & distribution

- **Versioning:** SemVer, with git tags `vX.Y.Z`.
- **Install:** `cargo install --path .`, or a PKGBUILD installed with `makepkg -si`.
- **Updates:** No auto-update. You rebuild from git, which stays offline-safe by design.
- **Signing:** Not needed for personal use. Signing git tags is optional.
- **Before installing a new version:** The automatic backup and export run (§19).

## 27. Dev setup

> The commands below are the proposed CLI.

**Prerequisites:** rustup (stable), fzf, llama.cpp or Ollama, and one GGUF model.

```sh
git clone <repo> life-os && cd life-os
cargo build

# use a throwaway data dir while developing
export LIFEOS_DATA_DIR=./dev-data
cargo run -- seed      # fill dev-data with sample entries
cargo run              # TUI
cargo run -- web       # web page on 127.0.0.1
cargo run -- add "call dentist friday 15:00"

cargo test
cargo clippy
cargo deny check
```

## 28. Repository layout (proposed)

```
life-os/
├── Cargo.toml
├── deny.toml              # bans network-client crates, checks licenses
├── src/
│   ├── main.rs            # DONE/TODO header comment lives here
│   ├── core/              # entry.rs, store.rs, module.rs, log.rs, replay.rs, upcast.rs
│   ├── modules/           # diary, notes, todo, done, habits, daily,
│   │                      # timeline, cubes, dictionary, diagnostics
│   ├── ai/                # provider.rs, llamacpp.rs, ollama.rs, null.rs,
│   │                      # confidence.rs, retrieval.rs
│   ├── parse/             # rule-based NL parser
│   ├── ui/
│   │   ├── tui/           # ratatui
│   │   └── web/           # html.rs, input.rs (axum)
│   ├── search.rs
│   ├── tags.rs
│   ├── theme.rs
│   ├── crypto.rs
│   └── config.rs
├── prompts/               # versioned prompt templates
├── tests/
│   ├── fixtures/          # logs per schema version, parser sentences
│   └── golden/            # saved AI outputs
├── docs/
│   └── adr/
├── CHANGELOG.md
├── Project.md
└── README.md
```

## 29. Conventions & changelog

- **DONE / TODO header comment at the top of `main.rs`:** Record every new feature there.
- **`CHANGELOG.md`:** One section per released version, written from the DONE list when tagging.
- **New parts:** Add them by implementing the shared traits (`Entry`, `Module`), never by copying another tab.
- **Decisions:** New ones get an ADR row in §25 before they are built.

## 30. Related projects

| Project | Relation |
|---|---|
| **timeline-cli** | A Rust CLI that draws the day as a boxed horizontal timeline of labeled blocks (sleep, game, eat, work) with a numbered scale and a "now" arrow. It is meant to be piped together with the todo and calendar parts. |
| **octahedron-shimeji** | A Rust library for the desktop companion window (§15). |

### Dictionary data sources

The following GitHub repositories were collected as dictionary candidates:

- `matthewreagan/WebstersEnglishDictionary`
- `sidrakesh93/JSON-Dictionary`
- `ogun/guncel-turkce-sozluk`
- `bora-7/tdk-12-kindle`
- `bilalozdemir/tr-word-list`
- `anezih/lugatim-stardict`

## 31. Glossary

| Term | Meaning |
|---|---|
| **dortyuzlu** | The central data directory, `~/dortyuzlu` |
| **Background log** | `history.jsonl`, the append-only record of every event |
| **Foreground view** | What you see: the log replayed, with removed items hidden |
| **Event** | One line in the log: add, edit, remove, done, check-in, AI suggestion, AI answer… |
| **Entry** | Anything stored: task, diary entry, note, habit, block, word… |
| **Module** | One part / tab of the app, built on the shared traits |
| **Capture** | Typing one line that becomes a structured task |
| **Briefing** | The daily summary shown on the first open of the day |
| **Cube** | A todo in a form that can be placed on the timeline |
| **Block** | A cube placed on the timeline with a start and end time |
| **Todo group** | Easily done / needs daily work / resurfaces every day / secondary / serotonin |
| **Serotonin todo** | A feel-good item |
| **Provider** | An AI backend behind the provider trait (llama.cpp, Ollama, Null) |
| **NullProvider / fallback parser** | The rule-based parser used when no model is loaded |
| **Suggestion** | A proposed change from the AI, waiting for yes or no |
| **Upcaster** | A function that upgrades an old event to the current schema version |
| **Shimeji** | The black cube desktop companion |

## 32. Long-term ideas (not yet scoped)

- Arduino-based sensor input
- Optional ingestion of OS activity logs (e.g. htop) into the timeline
- A possible companion website / social space for other users
- A phone version, with Termux as an initial possibility
- Optional integration with Obsidian
- An optional bucket-list module
- An option for the shimeji cube to take over the cursor

---

*Living spec. Update §23 as work gets done and §25 as decisions are made.*
