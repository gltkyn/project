# Mobile Librarian

The app is a collection of functions and protocols. A utility is a sequence of functions acting on data. A route connects an event to a utility.

## Hierarchy

| Layer | File | Responsibility |
|---|---|---|
| Primitives | `docs/primitives.mjs` | Clock, identifier generation, list insertion, lookup, removal, record construction and update. Each accepts the data it needs without knowing the application or list name. |
| List directory | `docs/lists.mjs` | Stored lists, shared fields, links and insertion rules. |
| Tags | `docs/tags.mjs` | Validate tags and derive a reverse index from current records. |
| Record descriptions | `docs/record-types.mjs` | Record-specific defaults and whether text is preserved verbatim or linked to a diary entry. |
| Domain functions | `docs/model.mjs`, `docs/actions.mjs`, `docs/librarian.mjs`, interpreter modules | Relationship checks, time intervals, language interpretation, scheduling, session state and validation. |
| Protocols | `docs/protocols.mjs` | Named ordered sequences, argument bindings, optional conditions, nested sequences and event routes. |
| Coordination | `docs/protocol-engine.mjs`, `docs/coordinator.mjs` | Register operations with their input counts, validate protocols and connect their functions once. Dispatch later using those established connections. |
| Persistence | `docs/storage.mjs` | Read and write the existing Library in one IndexedDB transaction per mutation. Validate the entire book and reject conflicting revisions. |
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

Submitting a line fires `diary:submit`. The route selects `diary.capture`, which reads the clock, recognises session cues, analyses the text, inserts the verbatim diary record and conditionally runs either session observation or `draft.apply`. The latter is another protocol with four steps, checking the source, creating or completing a record, applying metadata and optionally scheduling a block. The same draft protocol is reused when the user accepts an interpretation later.

The UI receives the outcome and displays the short-lived notice. An explicit unambiguous Todo is saved immediately with its diary source. Ambiguous interpretations continue to request review. Undo is a separate event that restores the previous state while retaining the original diary entry.

## Event routes

The [generated catalogue](CATALOGUE.md) lists every event, ordered workflow, callable operation, stored list and source module. Queries use dispatch on the current snapshot. Mutations use submit and commit in a single transaction.

Run `node mobile/catalogue.mjs` after editing code. The test suite runs the same generator with `--check` to catch stale links, missing contracts and mismatched argument counts. Generation uses Acorn locally or the parser bundled with Node 24. The parser only runs during development.

To introduce a capability that only requires existing operations, edit the protocol file. A step names an operation and arguments. `ref('payload.text')` binds an argument from the event; `ref('item.id')` binds an earlier step's output. `as` names that output; `when` and `unless` select steps according to data. A `call` step invokes another named workflow. A new event route can point to an existing sequence. Register new operations in `docs/functions.mjs` and describe their inputs, outputs and effects in `mobile/contracts.mjs`.

The current list format is unchanged. Deploying the new files doesn't require converting existing records. Protocol edits take effect when the app starts with the new cached code. There is no user-facing editor or runtime reload in this phase.

## Boundaries of this phase

This establishes reusable functions and protocol-driven coordination for the working mobile utilities. It does not yet implement a general life simulation, regularity learning, automatically compressible ghost blocks, a durable event queue or encrypted storage. The UI is still assembled with its existing JavaScript presentation functions. Some domain operations intentionally retain internal logic for maintaining invariants. These are candidates for further decomposition where it creates useful reusable operations.

Run `node --test mobile/tests/*.mjs`. The protocol tests exercise the same dispatcher used by the UI, including new routes built only from configuration, ordered and conditional calls, automatic Diary-to-Todo conversion, review, scheduling, session completion and undo.
