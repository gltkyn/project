## Whole-system pseudocode

### Mobile Diary to Timeline

```text
diary:submit(text)
    save the verbatim entry and process it in one transaction
    for a session cue, update the matching session and stop
    interpret language using the entry time
    guard the whole clause against negation, conditions, quotes and questions
    split independent action phrases that share a plan cue
    keep object lists, compound durations and destination references together
    extract time and place separately for each action
    preserve writing order even when scheduling gives fixed times priority
    a duration-only follow-up can fill one untouched Todo from the preceding entry today
    link both entries to that bullet and use its existing date and start
    keep uncertain actions for review
    for each clear commitment, insert a Todo linked to (entry, part)
        keep the date, duration, place and any unbooked start
        explicit free interval → planned block linked by taskId
        duration alone → ghost in the first fitting gap if available
        otherwise → keep the Todo without inventing a block
    show the result above the Diary input with Undo

blocks.save
    use the selected Todo or create one for a new activity
    protect occupied plans and recorded sessions
    move displaced ghosts to free time within their original constraints
    retain a Todo without a block when no such time exists

render
    resolve entry → action → blocks and the reverse links by ID
    show the blocks for the selected local day on Timeline
    never run scheduling while rendering
```

### Mobile list and tag operations

```text
list:read(kind)
    select registered shelf by kind
    return a detached copy
tags:set(kind, id, tags)
    begin revision-checked transaction
    select shelf and find record
    normalize tags, remove duplicates and replace record tags
    validate book and commit, or roll back on failure
tags:list()
    group current records by tag across all registered shelves
    return each tag and its list of (kind, id) references
```

The [mobile catalogue](mobile/CATALOGUE.md) gives the remaining routes and ordered calls.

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
            create a question/request event
            send it through the question/input organ
            present a notification with choices or required fields
            mark this work as awaiting the user's answer
            save its event ID and processing cursor
            release the worker; the Librarian remains available
            (The user's answer will arrive as a separate event.)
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
begins. There is no parallel organ execution. Asking the user does not hold the worker
or Librarian hostage: the question is one event, and the user's answer is a separate,
later event. The Librarian remains available between them. The answer event identifies
the question/work it responds to; the Librarian records the answer and resumes the
paused work from its saved cursor. The exact loop-detection and failure-path rules
remain **OPEN**; a fixed depth limit must not silently truncate valid user-authored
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
    mark current work WAITING_FOR_ANSWER and save its cursor
    return control to the Librarian

ON USER ANSWER(question_id, answer):
    submit a separate answer event
    match answer to question_id and paused work
    validate answer and update record through Librarian
    if information is still missing, create another question event
    otherwise resume paused work from its saved cursor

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
technical limit. Multiple facts and suggestions are allowed. If interpretation cannot
resolve information needed for an operation, it returns a structured request for
clarification to the Librarian. The Librarian uses the question/input organ to ask
the user and receives the answer as a new event. Uncertain future intentions can
produce ghost Blocks.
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
    state = GHOST | PLANNED | ACTUAL,
    planned/actual timestamps as applicable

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

A scheduled suggestion follows this confirmed lifecycle:

1. **GHOST:** a proposed placement, awaiting the user's validation. It may be moved,
   postponed or removed. If its gap becomes occupied, the Librarian decides when and
   where to move it to another suitable gap; there is no fixed recalculation timetable.
2. **PLANNED:** the user validated the ghost. It is now a normal planned Block.
3. **ACTUAL:** the user starts the activity. Record the actual start; if it starts early,
   move the Block to immediately after NOW.
4. **DONE:** the activity is finished. Record the actual end, create a Done record and
   update the associated Todo when one exists.

Validation happens before the activity starts; it is not the same as confirming that
the user is doing the activity at its scheduled time.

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

WHEN user validates a GHOST:
    change state GHOST -> PLANNED

WHEN planned activity starts (including an early start):
    change state PLANNED -> ACTUAL
    record actual start
    if it starts early, move Block to immediately after NOW

WHEN activity finishes (including an early finish):
    record actual end
    if it finishes early, trim unused trailing planned time
    create Done record with actual times
    set Todo.is_done when a Todo exists
    update Timeline through Librarian
    record operations in Diary history

WHEN a PLANNED activity approaches/arrives:
    notify user and ask what they are doing
    if user is doing the activity, begin/continue ACTUAL state
    otherwise, user may postpone, move or cancel it
    update the Block/Todo through Librarian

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
