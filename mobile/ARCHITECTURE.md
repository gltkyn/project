# Mobile Librarian

The app is a collection of functions and protocols. A utility is a sequence of functions acting on data. A route connects an event to a utility.

## Hierarchy

| Layer | File | Responsibility |
|---|---|---|
| Primitives | `docs/primitives.mjs` | Clock, identifier generation, list insertion, lookup, removal, record construction and update. Each accepts the data it needs without knowing the application or list name. |
| List directory | `docs/lists.mjs` | Stored lists, shared fields, links and insertion rules. |
| Tags | `docs/tags.mjs` | Validate tags and derive a reverse index from current records. |
| Record descriptions | `docs/record-types.mjs` | Record-specific defaults and whether text is preserved verbatim or linked to a diary entry. |
| Domain functions | `docs/model.mjs`, `docs/blocks.mjs`, `docs/actions.mjs`, `docs/librarian.mjs`, interpreter modules | Relationship checks, time intervals, language interpretation, scheduling, session state and validation. |
| Protocols | `docs/protocols.mjs` | Named ordered sequences, argument bindings, optional conditions, nested sequences and event routes. |
| Coordination | `docs/protocol-engine.mjs`, `docs/coordinator.mjs` | Register operations with their input counts, validate protocols and connect their functions once. Dispatch later using those established connections. |
| Persistence | `docs/storage.mjs` | Enqueue durably, then atomically commit the event, change history and dequeue in IndexedDB. Validate the entire book and reject conflicting revisions. |
| Triggers and presentation | `docs/app.mjs` | Capture input, submit named events and render results. The UI still contains presentation logic and read-only queries. |

The protocol file contains data declarations, not code to perform actions. The engine resolves named functions and nested workflows during startup. Missing operations, invalid references, incorrect input counts, duplicate outputs and recursive workflow dependencies fail at setup. Execution uses the resolved connections, with no parsing or dynamic code evaluation per event.

## Add a record

`record.insert` is the shared insertion protocol.

1. Describe the record and obtain its target list, text and metadata.
2. Read the clock.
3. Generate an identifier.
4. Construct a record.
5. Insert the record in the provided list.

The insertion function is `add(list, value)`. It accepts any list. The clock accepts no information about the purpose of the time. The protocol handles connections between them. The record descriptions contain the differences between Diary, Todo and Done.

The existing `write()` compatibility interface runs the same insertion protocol. Blocks have additional domain constraints, such as time intervals and overlap checking. They use the same primitive record construction and insertion.

## Diary input

Rules in the interpreter and time parser extract actions and time facts. The `diary.capture` protocol reads the clock, handles session cues, saves the verbatim entry and selects automatic actions. `draft.capture` runs the shared `draft.apply` workflow for each clear clause. Stated intervals go first so suggestions can fit around them. Review uses the same draft workflow. The complete event commits in one revision-checked transaction. Undo restores the previous snapshot and retains the new Diary entry.

## Blocks and Timeline

- The Todo bullet owns its identity, title, status and link to the source entry and clause. A separate duration entry can supply missing timing to the same bullet through `durationEntryId`.
- A block adds an interval to the Todo through `taskId`. The stored title mirrors the bullet for compatibility with existing backups. Validation checks this relationship. A block can also hold an observed session. Historical Done intervals and older standalone blocks remain readable.
- `blocks.mjs` searches for time, places blocks and resolves links in both directions. `ghost: true` marks a movable suggestion for one open Todo. The date constraint stays on that Todo. Accepting the suggestion, saving a manual time or starting work fixes the interval. A conflicting request stays on its Todo with a Timeline marker and optional ghost alternative.
- `blocks:save` uses the shared insertion workflow for a new Todo when no existing bullet was selected. The explicit Diary time option inserts the entry and the Todo before placing the block. The former Timeline event names remain aliases.
- `blocks:connections` builds an in-memory index for the current snapshot. Timeline renders the ordered blocks and sessions for a local day. Diary, Todo and Done use the same index for navigation. View changes cannot create records or move suggestions.
- `diaryManaged` lets a clear source edit update one untouched plan in place. A manual rename or time decision, separate duration source, session or completion ends this behavior. Tags stay independent. Older backups without these optional fields load unchanged.

## Event routes

The [generated catalogue](CATALOGUE.md) lists every event, ordered workflow, callable operation, stored list and source module. Queries use dispatch on the current snapshot. Mutations use submit and commit in a single transaction.

Run `node mobile/catalogue.mjs` after editing code. The test suite runs the same generator with `--check` to catch stale links, missing contracts and mismatched argument counts. Generation uses Acorn locally or the parser bundled with Node 24. The parser only runs during development.

To introduce a capability that only requires existing operations, edit the protocol file. A step names an operation and arguments. `ref('payload.text')` binds an argument from the event; `ref('item.id')` binds an earlier step's output. `as` names that output; `when` and `unless` select steps according to data. A `call` step invokes another named workflow. A new event route can point to an existing sequence. Register new operations in `docs/functions.mjs` and describe their inputs, outputs and effects in `mobile/contracts.mjs`.

The current list format is unchanged. Deploying the new files doesn't require converting existing records. Protocol edits take effect when the app starts with the new cached code. There is no user-facing editor or runtime reload in this phase.

## Boundaries of this phase

This establishes reusable functions and protocol-driven coordination for the working mobile utilities. It does not yet implement a general life simulation, automatic splitting or compression of ghost blocks or encrypted storage. The UI is still assembled with its existing JavaScript presentation functions. Some domain operations intentionally retain internal logic for maintaining invariants. These are candidates for further decomposition where it creates useful reusable operations.

Run `node --test mobile/tests/*.mjs`. The protocol tests exercise the same dispatcher used by the UI, including new routes built only from configuration, ordered and conditional calls, automatic Diary-to-Todo conversion, review, scheduling, session completion and undo.

