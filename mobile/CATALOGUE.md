# Mobile Library

Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.

## Lists

All records share id, text, created, tags. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.

| Module | List | Additional fields | References |
|---|---|---|---|
| Diary | entries | — | — |
| Todo | tasks | status, diaryManaged, part, plannedDay, plannedTime, minutes, location | entryId → entries, durationEntryId → entries |
| Done | dones | part, plannedDay, plannedTime, minutes, location | entryId → entries, reportId → entries, taskId → tasks |
| Blocks | blocks | start, end, ghost, session | taskId → tasks, doneId → dones |

## Operations

[Function registry](../docs/functions.mjs) and [contracts](contracts.mjs)

| Function | Returns | Effect |
|---|---|---|
| `clock.now()` | milliseconds | Reads local clock |
| `record.id()` | UUID | Allocates an identifier |
| `record.describe(book, kind, text, entryId, part)` | list, text, fields | Checks links and selects a shelf |
| `record.make(text, fields, id, created)` | record | Constructs without insertion |
| `record.update(record, fields)` | record | Applies fields in place |
| `record.timestamp(record, created)` | record | Sets creation time |
| `record.rename(book, kind, id, text)` | void | Updates matching titles and links |
| `record.remove(book, kind, id, now)` | void | Removes and detaches links or reopens Todo |
| `record.isLinkedType(kind)` | boolean | Checks allowed Diary destinations |
| `library.shelf(book, kind)` | live list | Reads a registered collection |
| `library.restore(book, data, preserveEntry)` | void | Validates and replaces book contents, optionally retaining source |
| `list.copy(list)` | snapshot | Deep copies the list |
| `list.add(list, value)` | value | Prepends to list |
| `list.move(source, destination, key, value)` | item | Transfers item between lists |
| `list.find(list, key, value)` | item | Reads first match or throws |
| `list.remove(list, key, value)` | item | Detaches first match |
| `list.delete(list, key, value)` | void | Deletes first match |
| `tags.set(book, kind, id, tags)` | item | Replaces tags when supplied |
| `tags.list(book)` | tag and item references | Builds reverse index without writes |
| `diary.analyze(book, text, created)` | analysis or undefined | Tolerates failed interpretation |
| `diary.prepare(book, text, created, entryId, now)` | analysis | Previews actions and scheduling |
| `diary.automatic(analysis, now)` | drafts or undefined | Selects clear actions for automatic capture |
| `diary.revise(book, kind, id, text, now)` | revision outcome | Updates an untouched single plan after a Diary edit |
| `draft.capture(book, entryId, drafts)` | items | Applies draft.apply to stated intervals before flexible plans |
| `diary.result(entry, cue, analysis, drafts, observed, items)` | capture result | Combines results |
| `draft.check(book, entryId, draft)` | void | Rejects repeated links |
| `draft.item(book, entryId, draft)` | item | Creates a record or completes a match |
| `draft.details(item, draft)` | interval or null | Writes scheduling metadata |
| `draft.schedule(book, item, draft, range)` | block | Schedules linked time |
| `todo.complete(book, id)` | Done | Closes Todo and inserts Done |
| `todo.reopen(book, id)` | void | Reopens Todo and removes Done |
| `blocks.connections(book)` | snapshot lookup functions | Resolves sources, bullets and chronological blocks by ID |
| `blocks.needsTodo(block)` | boolean | Checks if a new block needs a Todo |
| `blocks.save(book, block, newTask, now)` | block | Adds or edits linked time and relocates displaced ghosts |
| `blocks.freeSlot(book, date, minutes, now)` | interval or null | Searches fixed day or seven dates |
| `session.cue(text)` | cue or undefined | Matches a session phrase |
| `session.observe(book, entry)` | block or undefined | May update session or breaks |
| `session.review(book, id, now, answer)` | void | Discards or confirms and logs work |
| `session.location(book, id, start, place)` | void | Updates matching active session |

## Events and protocols

[Ordered steps and argument bindings](../docs/protocols.mjs). A question mark marks a conditional step.

| Event | Workflow | Ordered calls | Result |
|---|---|---|---|
| nested | record.insert | record.describe → clock.now → record.id → record.make → list.add | inserted |
| nested | draft.apply | draft.check → draft.item → draft.details → draft.schedule? | item |
| diary:submit | diary.capture | clock.now → session.cue → diary.analyze? → diary.automatic → record.insert → record.timestamp → session.observe? → draft.capture? → diary.result | result |
| diary:explicit | diary.explicit | record.insert → record.isLinkedType → record.insert? | entry |
| diary:preview | diary.preview | diary.prepare | analysis |
| diary:approve | draft.accept | draft.apply | item |
| record:add | record.add | record.insert → tags.set | record |
| record:edit | record.edit | clock.now → diary.revise → record.rename → tags.set | revision |
| tags:set | tags.set | tags.set | item |
| tags:list | tags.list | tags.list | tags |
| list:read | list.read | library.shelf → list.copy | items |
| record:remove | record.delete | clock.now → record.remove | void |
| diary:link | diary.link | record.rename → tags.set → record.insert | item |
| todo:complete | todo.complete | todo.complete | done |
| todo:reopen | todo.reopen | todo.reopen | void |
| blocks:connections | blocks.connections | blocks.connections | index |
| blocks:save, timeline:save | blocks.save | clock.now → record.rename? → record.insert? → tags.set? → blocks.needsTodo → record.insert? → blocks.save → tags.set | block |
| blocks:free-slot, timeline:free-slot | blocks.freeSlot | blocks.freeSlot | slot |
| session:review | session.review | clock.now → session.review | void |
| session:location | session.location | session.location | void |
| library:restore | library.restore | library.restore | void |

## Source directory

Named JavaScript functions and assigned function expressions in the mobile runtime, including private helpers. Links point to their definitions. Anonymous callbacks stay with their caller.

- [actions.mjs](../docs/actions.mjs) imports blocks.mjs, blocks.mjs, model.mjs, primitives.mjs, when.mjs, interpreter.mjs, protocol-engine.mjs, protocols.mjs
  - [`key(text)`](../docs/actions.mjs#L10) · [`durationAction(book, previous, raw, created, entryId)`](../docs/actions.mjs#L13) · [`prepare(book, raw, created, entryId=null, now=created)`](../docs/actions.mjs#L33) · [`automaticDrafts(analysis, now)`](../docs/actions.mjs#L93) · [`checkDraft(book, entryId, draft)`](../docs/actions.mjs#L98) · [`draftItem(book, entryId, {part,kind,text,matchId,durationFor})`](../docs/actions.mjs#L102) · [`draftDetails(item, draft)`](../docs/actions.mjs#L130) · [`draftSchedule(book, item, {kind,ghost,now}, range, id)`](../docs/actions.mjs#L139) · [`applyDraft(book, entryId, draft)`](../docs/actions.mjs#L153) · [`captureDrafts(book, entryId, drafts)`](../docs/actions.mjs#L159) · [`revise(book, kind, id, text, now)`](../docs/actions.mjs#L180)
- [app.mjs](../docs/app.mjs) imports tag-field.mjs, librarian.mjs, home.mjs, coordinator.mjs, tokenize.mjs, model.mjs, icons.mjs
  - [`$(s)`](../docs/app.mjs#L9) · [`countLabel(n, label, plural=label+'s')`](../docs/app.mjs#L14) · [`live()`](../docs/app.mjs#L18) · [`node(tag, cls, text)`](../docs/app.mjs#L19) · [`action(label, glyph, fn, cls)`](../docs/app.mjs#L25) · [`niceDate(key)`](../docs/app.mjs#L35) · [`relative(key)`](../docs/app.mjs#L38) · [`toast(text, label, fn, ms=5000)`](../docs/app.mjs#L44) · [`report(e)`](../docs/app.mjs#L55) · [`change(event, payload, message, after, keepDiary=false)`](../docs/app.mjs#L68) · [`sections()`](../docs/app.mjs#L97) · [`go(target, instant=false)`](../docs/app.mjs#L110) · [`diaryScroll(history)`](../docs/app.mjs#L119) · [`release(e)`](../docs/app.mjs#L150) · [`blockLabel(block)`](../docs/app.mjs#L179) · [`revealBlock(block)`](../docs/app.mjs#L183) · [`jumpBlock(block)`](../docs/app.mjs#L189) · [`captureMessage({auto,items})`](../docs/app.mjs#L196) · [`saveDiary(raw)`](../docs/app.mjs#L211) · [`preview(entry)`](../docs/app.mjs#L247) · [`inspect(entry)`](../docs/app.mjs#L250) · [`evidence(entry, analysis, draft, expanded)`](../docs/app.mjs#L257) · [`toggle(label, checked)`](../docs/app.mjs#L283) · [`durationText(n)`](../docs/app.mjs#L292) · [`review(entry, analysis, index=0, inspecting=false)`](../docs/app.mjs#L293) · [`update()`](../docs/app.mjs#L344) · [`paintSession(el, s, from, to, now, vertical=false)`](../docs/app.mjs#L399) · [`elapsed(ms)`](../docs/app.mjs#L409) · [`sessionLabel(s)`](../docs/app.mjs#L410) · [`sessionButton(b, now)`](../docs/app.mjs#L414) · [`refreshSessions(prompt=true)`](../docs/app.mjs#L428) · [`sessionSheet(b)`](../docs/app.mjs#L442) · [`answerSession(b, answer)`](../docs/app.mjs#L469) · [`editSession(b)`](../docs/app.mjs#L472) · [`local(label, t)`](../docs/app.mjs#L475) · [`read()`](../docs/app.mjs#L478) · [`homeSettings()`](../docs/app.mjs#L497) · [`locateSession(block)`](../docs/app.mjs#L516) · [`setMode(kind)`](../docs/app.mjs#L530) · [`resizeWriting()`](../docs/app.mjs#L540) · [`clearWriting()`](../docs/app.mjs#L544) · [`show(title)`](../docs/app.mjs#L572) · [`menu()`](../docs/app.mjs#L587) · [`field(label, type, value='')`](../docs/app.mjs#L616) · [`submit(label, fn, del, removeLabel='Remove')`](../docs/app.mjs#L630) · [`actionLinks(item, showItem=true)`](../docs/app.mjs#L642) · [`sourceLink(item)`](../docs/app.mjs#L651) · [`blockSources(block)`](../docs/app.mjs#L657) · [`edit(kind, record)`](../docs/app.mjs#L664) · [`saved(result)`](../docs/app.mjs#L699) · [`save()`](../docs/app.mjs#L701) · [`remove()`](../docs/app.mjs#L705) · [`editBlock(record=null, taskId=null, hour=null, draft=null, taskTags)`](../docs/app.mjs#L712) · [`syncTitle()`](../docs/app.mjs#L740) · [`overnight()`](../docs/app.mjs#L755) · [`list(kind, records)`](../docs/app.mjs#L783) · [`heightAt(time)`](../docs/app.mjs#L841) · [`positionNow()`](../docs/app.mjs#L842) · [`timeline()`](../docs/app.mjs#L850) · [`setDate(key, time)`](../docs/app.mjs#L906) · [`render()`](../docs/app.mjs#L917) · [`backups()`](../docs/app.mjs#L927) · [`tick()`](../docs/app.mjs#L965) · [`fit()`](../docs/app.mjs#L992)
- [blocks.mjs](../docs/blocks.mjs) imports model.mjs
  - [`intersects(block, {start,end})`](../docs/blocks.mjs#L3) · [`conflicts(book, range)`](../docs/blocks.mjs#L7) · [`freeSlot(book, date, minutes, now)`](../docs/blocks.mjs#L12) · [`suggestSlot(book, date, minutes, now)`](../docs/blocks.mjs#L25) · [`placeBlock(book, fields, now, ghost=false)`](../docs/blocks.mjs#L37) · [`needsTodo(fields)`](../docs/blocks.mjs#L55) · [`saveBlock(book, fields, newTask, now)`](../docs/blocks.mjs#L61) · [`connections(book)`](../docs/blocks.mjs#L82) · [`append(map, key, value)`](../docs/blocks.mjs#L88) · [`blocksFor(item)`](../docs/blocks.mjs#L104) · [`itemsFor(entry)`](../docs/blocks.mjs#L105) · [`itemFor(block)`](../docs/blocks.mjs#L106) · [`sourceFor(item)`](../docs/blocks.mjs#L107) · [`durationSourceFor(item)`](../docs/blocks.mjs#L108)
- [coordinator.mjs](../docs/coordinator.mjs) imports functions.mjs, protocol-engine.mjs, protocols.mjs, storage.mjs, storage.mjs
  - [`createCoordinator({now,configuration={workflows,events}}={})`](../docs/coordinator.mjs#L7) · [`submit(current, event, payload={})`](../docs/coordinator.mjs#L13)
- [engine.mjs](../docs/engine.mjs)
- [english.mjs](../docs/english.mjs) imports lexical.mjs
  - [`add(tag, words)`](../docs/english.mjs#L4) · [`verb(base, past, progressive, participle)`](../docs/english.mjs#L26) · [`lookupVerb(word)`](../docs/english.mjs#L57) · [`tagTokens(tokens)`](../docs/english.mjs#L58)
- [functions.mjs](../docs/functions.mjs) imports primitives.mjs, model.mjs, librarian.mjs, record-types.mjs, blocks.mjs, actions.mjs, lists.mjs, tags.mjs
  - [`op(arity, run)`](../docs/functions.mjs#L10) · [`analyze(book, text, created)`](../docs/functions.mjs#L11) · [`restore(book, data, preserveEntry)`](../docs/functions.mjs#L14) · [`location(book, id, start, place)`](../docs/functions.mjs#L19) · [`functions(now=primitives.now)`](../docs/functions.mjs#L23)
- [home.mjs](../docs/home.mjs)
  - [`hasHome()`](../docs/home.mjs#L3) · [`forgetHome()`](../docs/home.mjs#L6) · [`locate()`](../docs/home.mjs#L9) · [`fail()`](../docs/home.mjs#L11) · [`rememberHome()`](../docs/home.mjs#L20) · [`atHome()`](../docs/home.mjs#L23)
- [icons.mjs](../docs/icons.mjs)
  - [`icon(key)`](../docs/icons.mjs#L18)
- [index.html](../docs/index.html)
- [interpreter.mjs](../docs/interpreter.mjs) imports phrases.mjs, tokenize.mjs, english.mjs, when.mjs
  - [`upper(s)`](../docs/interpreter.mjs#L11) · [`placeName(s)`](../docs/interpreter.mjs#L12) · [`sentences(tokens, text)`](../docs/interpreter.mjs#L13) · [`flush()`](../docs/interpreter.mjs#L17) · [`splitClauses(sentence)`](../docs/interpreter.mjs#L35) · [`intent(text)`](../docs/interpreter.mjs#L41) · [`inspectClause(raw, now)`](../docs/interpreter.mjs#L68) · [`skip(reason)`](../docs/interpreter.mjs#L70) · [`inspectAction(raw, now, {kind,cue,review}, action, leading, corrections)`](../docs/interpreter.mjs#L112) · [`interpret(text, now)`](../docs/interpreter.mjs#L152)
- [lexical.mjs](../docs/lexical.mjs) imports vocabulary.mjs
  - [`reading(word)`](../docs/lexical.mjs#L29)
- [librarian.mjs](../docs/librarian.mjs) imports model.mjs
  - [`cue(text)`](../docs/librarian.mjs#L12) · [`pending(book, now)`](../docs/librarian.mjs#L16) · [`running(book, now)`](../docs/librarian.mjs#L21) · [`observe(book, entry)`](../docs/librarian.mjs#L28) · [`segments(s, until=s.end)`](../docs/librarian.mjs#L58) · [`add(to, rest)`](../docs/librarian.mjs#L61) · [`reviewSession(book, id, now, answer)`](../docs/librarian.mjs#L74)
- [lists.mjs](../docs/lists.mjs)
  - [`newLists()`](../docs/lists.mjs#L13) · [`shelf(book, name)`](../docs/lists.mjs#L14)
- [manifest.webmanifest](../docs/manifest.webmanifest)
- [mark.svg](../docs/mark.svg)
- [model.mjs](../docs/model.mjs) imports lists.mjs, tags.mjs, primitives.mjs, record-types.mjs, protocol-engine.mjs, protocols.mjs
  - [`empty()`](../docs/model.mjs#L8) · [`pad(n)`](../docs/model.mjs#L9) · [`day(ms = Date.now())`](../docs/model.mjs#L10) · [`clock(ms)`](../docs/model.mjs#L14) · [`shift(date, offset)`](../docs/model.mjs#L18) · [`stamp(date, time)`](../docs/model.mjs#L23) · [`interval(date, start, end)`](../docs/model.mjs#L29) · [`find(book, kind, id)`](../docs/model.mjs#L33) · [`add(book, kind, text, fields = {})`](../docs/model.mjs#L36) · [`links(book, id)`](../docs/model.mjs#L40) · [`linked(book, entryId, part)`](../docs/model.mjs#L46) · [`describeWrite(book, kind, text, entryId, part)`](../docs/model.mjs#L49) · [`write(book, kind, text, entryId = null, part = null)`](../docs/model.mjs#L68) · [`complete(book, id)`](../docs/model.mjs#L71) · [`reopen(book, id)`](../docs/model.mjs#L79) · [`rename(book, kind, id, text)`](../docs/model.mjs#L85) · [`remove(book, kind, id, now=Date.now())`](../docs/model.mjs#L99) · [`occupied(block)`](../docs/model.mjs#L125) · [`schedule(book, { id, text, taskId, start, end })`](../docs/model.mjs#L130) · [`validTime(t)`](../docs/model.mjs#L142) · [`validate(book)`](../docs/model.mjs#L143) · [`check(ok)`](../docs/model.mjs#L144) · [`validSession(s)`](../docs/model.mjs#L206)
- [night.js](../docs/night.js)
  - [`draw()`](../docs/night.js#L4) · [`rand()`](../docs/night.js#L13) · [`glow(x, y, r, color)`](../docs/night.js#L15) · [`xy(t, p)`](../docs/night.js#L40)
- [phrases.mjs](../docs/phrases.mjs) imports lexical.mjs, english.mjs
  - [`phrase(text)`](../docs/phrases.mjs#L11) · [`pastAction(text)`](../docs/phrases.mjs#L22) · [`planParts(action)`](../docs/phrases.mjs#L36)
- [primitives.mjs](../docs/primitives.mjs)
  - [`now()`](../docs/primitives.mjs#L2) · [`id()`](../docs/primitives.mjs#L3) · [`copy(list)`](../docs/primitives.mjs#L4) · [`add(list, value)`](../docs/primitives.mjs#L7) · [`find(list, key, value)`](../docs/primitives.mjs#L11) · [`update(record, fields)`](../docs/primitives.mjs#L16) · [`remove(list, key, value)`](../docs/primitives.mjs#L19) · [`makeRecord(text, fields, identifier, created)`](../docs/primitives.mjs#L24) · [`record(text, fields = {})`](../docs/primitives.mjs#L29) · [`move(source, destination, key, value)`](../docs/primitives.mjs#L34) · [`del(list, key, value)`](../docs/primitives.mjs#L39)
- [protocol-engine.mjs](../docs/protocol-engine.mjs)
  - [`own(object, key)`](../docs/protocol-engine.mjs#L3) · [`safe(key)`](../docs/protocol-engine.mjs#L4) · [`reference(path, known)`](../docs/protocol-engine.mjs#L5) · [`valueReader(spec, known)`](../docs/protocol-engine.mjs#L11) · [`compileProtocols({workflows,events}, operations)`](../docs/protocol-engine.mjs#L19) · [`compile(name)`](../docs/protocol-engine.mjs#L21) · [`run(...args)`](../docs/protocol-engine.mjs#L57) · [`run(name, ...args)`](../docs/protocol-engine.mjs#L76) · [`dispatch(event, book, payload={})`](../docs/protocol-engine.mjs#L80)
- [protocols.mjs](../docs/protocols.mjs)
  - [`ref(path)`](../docs/protocols.mjs#L4) · [`step(op, args, as, condition={})`](../docs/protocols.mjs#L5) · [`call(name, args, as, condition={})`](../docs/protocols.mjs#L6) · [`event(steps, result)`](../docs/protocols.mjs#L7) · [`p(key)`](../docs/protocols.mjs#L8)
- [record-types.mjs](../docs/record-types.mjs) imports lists.mjs
- [storage.mjs](../docs/storage.mjs) imports model.mjs
  - [`openBook()`](../docs/storage.mjs#L4) · [`access(current, change)`](../docs/storage.mjs#L17)
- [style.css](../docs/style.css)
- [sw.js](../docs/sw.js)
- [tag-field.mjs](../docs/tag-field.mjs)
  - [`tagField(field, record)`](../docs/tag-field.mjs#L1)
- [tags.mjs](../docs/tags.mjs) imports lists.mjs, primitives.mjs
  - [`normalizeTags(values)`](../docs/tags.mjs#L6) · [`setTags(book, kind, id, values)`](../docs/tags.mjs#L17) · [`listTags(book)`](../docs/tags.mjs#L22)
- [tokenize.mjs](../docs/tokenize.mjs) imports engine.mjs
  - [`fallback(text)`](../docs/tokenize.mjs#L13) · [`tokenize(text)`](../docs/tokenize.mjs#L27)
- [touch.png](../docs/touch.png)
- [vocabulary.mjs](../docs/vocabulary.mjs)
- [when.mjs](../docs/when.mjs) imports model.mjs, english.mjs
  - [`dateFor(phrase, now, isPast)`](../docs/when.mjs#L19) · [`minuteCount(value, unit)`](../docs/when.mjs#L47) · [`parseClock(raw)`](../docs/when.mjs#L56) · [`rangeClocks(a, b, warnings)`](../docs/when.mjs#L69) · [`extractWhen(text, now, isPast)`](../docs/when.mjs#L87) · [`uncertain(value)`](../docs/when.mjs#L90) · [`followUpMinutes(raw, now)`](../docs/when.mjs#L186)

## Offline tokenizer

[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.
