# Mobile Library

Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.

## Lists

All records share id, text, created, tags. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.

| Module | List | Additional fields | References |
|---|---|---|---|
| Diary | entries | — | — |
| Todo | tasks | status, part, plannedDay, plannedTime, minutes, location | entryId → entries |
| Done | dones | part, plannedDay, plannedTime, minutes, location | entryId → entries, reportId → entries, taskId → tasks |
| Timeline | blocks | start, end, session | taskId → tasks, doneId → dones |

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
| `record.remove(book, kind, id)` | void | Removes and detaches links or reopens Todo |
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
| `diary.automatic(analysis)` | draft or undefined | Selects automatic action |
| `diary.result(entry, cue, analysis, automatic, observed, item)` | capture result | Combines results |
| `draft.check(book, entryId, draft)` | void | Rejects repeated links |
| `draft.item(book, entryId, draft)` | item | Creates a record or completes a match |
| `draft.details(item, draft)` | interval or null | Writes scheduling metadata |
| `draft.schedule(book, item, draft, range)` | block | Schedules linked time |
| `todo.complete(book, id)` | Done | Closes Todo and inserts Done |
| `todo.reopen(book, id)` | void | Reopens Todo and removes Done |
| `timeline.schedule(book, block)` | block | Checks conflicts then adds or edits block |
| `timeline.freeSlot(book, date, minutes, now)` | interval or null | Searches fixed day or seven dates |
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
| diary:submit | diary.capture | clock.now → session.cue → diary.analyze? → diary.automatic → record.insert → record.timestamp → session.observe? → draft.apply? → diary.result | result |
| diary:explicit | diary.explicit | record.insert → record.isLinkedType → record.insert? | entry |
| diary:preview | diary.preview | diary.prepare | analysis |
| diary:approve | draft.accept | draft.apply | item |
| record:add | record.add | record.insert → tags.set | record |
| record:edit | record.edit | record.rename → tags.set | void |
| tags:set | tags.set | tags.set | item |
| tags:list | tags.list | tags.list | tags |
| list:read | list.read | library.shelf → list.copy | items |
| record:remove | record.delete | record.remove | void |
| diary:link | diary.link | record.rename → tags.set → record.insert | item |
| todo:complete | todo.complete | todo.complete | done |
| todo:reopen | todo.reopen | todo.reopen | void |
| timeline:save | timeline.save | record.rename? → record.insert? → tags.set? → timeline.schedule → tags.set | block |
| timeline:free-slot | timeline.freeSlot | timeline.freeSlot | slot |
| session:review | session.review | clock.now → session.review | void |
| session:location | session.location | session.location | void |
| library:restore | library.restore | library.restore | void |

## Source directory

Named JavaScript functions and assigned function expressions in the mobile runtime, including private helpers. Links point to their definitions. Anonymous callbacks stay with their caller.

- [actions.mjs](../docs/actions.mjs) imports model.mjs, interpreter.mjs, protocol-engine.mjs, protocols.mjs
  - [`key(text)`](../docs/actions.mjs#L6) · [`overlaps(book, {start,end})`](../docs/actions.mjs#L7) · [`freeSlot(book, date, minutes, now)`](../docs/actions.mjs#L10) · [`suggestSlot(book, date, minutes, now)`](../docs/actions.mjs#L23) · [`prepare(book, raw, created, entryId=null, now=created)`](../docs/actions.mjs#L33) · [`checkDraft(book, entryId, draft)`](../docs/actions.mjs#L81) · [`draftItem(book, entryId, {part,kind,text,matchId})`](../docs/actions.mjs#L85) · [`draftDetails(item, draft)`](../docs/actions.mjs#L95) · [`draftSchedule(book, item, {kind}, range)`](../docs/actions.mjs#L104) · [`applyDraft(book, entryId, draft)`](../docs/actions.mjs#L118)
- [app.mjs](../docs/app.mjs) imports tag-field.mjs, librarian.mjs, home.mjs, coordinator.mjs, tokenize.mjs, model.mjs, model.mjs, icons.mjs
  - [`$(s)`](../docs/app.mjs#L10) · [`countLabel(n, label, plural=label+'s')`](../docs/app.mjs#L15) · [`live()`](../docs/app.mjs#L19) · [`node(tag, cls, text)`](../docs/app.mjs#L20) · [`action(label, glyph, fn, cls)`](../docs/app.mjs#L26) · [`niceDate(key)`](../docs/app.mjs#L36) · [`relative(key)`](../docs/app.mjs#L39) · [`toast(text, label, fn, ms=5000)`](../docs/app.mjs#L45) · [`report(e)`](../docs/app.mjs#L55) · [`change(event, payload, message, after, keepDiary=false)`](../docs/app.mjs#L68) · [`sections()`](../docs/app.mjs#L97) · [`go(target, instant=false)`](../docs/app.mjs#L108) · [`diaryScroll(history)`](../docs/app.mjs#L117) · [`release(e)`](../docs/app.mjs#L148) · [`saveDiary(raw)`](../docs/app.mjs#L177) · [`preview(entry)`](../docs/app.mjs#L197) · [`inspect(entry)`](../docs/app.mjs#L200) · [`evidence(entry, analysis, draft, expanded)`](../docs/app.mjs#L207) · [`toggle(label, checked)`](../docs/app.mjs#L233) · [`durationText(n)`](../docs/app.mjs#L242) · [`review(entry, analysis, index=0, inspecting=false)`](../docs/app.mjs#L243) · [`update()`](../docs/app.mjs#L294) · [`paintSession(el, s, from, to, now, vertical=false)`](../docs/app.mjs#L349) · [`elapsed(ms)`](../docs/app.mjs#L359) · [`sessionLabel(s)`](../docs/app.mjs#L360) · [`sessionButton(b, now)`](../docs/app.mjs#L364) · [`refreshSessions(prompt=true)`](../docs/app.mjs#L378) · [`sessionSheet(b)`](../docs/app.mjs#L392) · [`answerSession(b, answer)`](../docs/app.mjs#L418) · [`editSession(b)`](../docs/app.mjs#L421) · [`local(label, t)`](../docs/app.mjs#L424) · [`read()`](../docs/app.mjs#L427) · [`homeSettings()`](../docs/app.mjs#L446) · [`locateSession(block)`](../docs/app.mjs#L465) · [`setMode(kind)`](../docs/app.mjs#L479) · [`resizeWriting()`](../docs/app.mjs#L489) · [`clearWriting()`](../docs/app.mjs#L493) · [`show(title)`](../docs/app.mjs#L521) · [`menu()`](../docs/app.mjs#L536) · [`field(label, type, value='')`](../docs/app.mjs#L565) · [`submit(label, fn, del, removeLabel='Remove')`](../docs/app.mjs#L579) · [`edit(kind, record)`](../docs/app.mjs#L591) · [`editBlock(record=null, taskId=null, hour=null, draft=null, taskTags)`](../docs/app.mjs#L624) · [`syncTitle()`](../docs/app.mjs#L650) · [`overnight()`](../docs/app.mjs#L665) · [`list(kind, records)`](../docs/app.mjs#L682) · [`heightAt(time)`](../docs/app.mjs#L738) · [`positionNow()`](../docs/app.mjs#L739) · [`timeline()`](../docs/app.mjs#L747) · [`setDate(key, time)`](../docs/app.mjs#L798) · [`render()`](../docs/app.mjs#L809) · [`backups()`](../docs/app.mjs#L818) · [`tick()`](../docs/app.mjs#L856) · [`fit()`](../docs/app.mjs#L883)
- [coordinator.mjs](../docs/coordinator.mjs) imports functions.mjs, protocol-engine.mjs, protocols.mjs, storage.mjs, storage.mjs
  - [`createCoordinator({now,configuration={workflows,events}}={})`](../docs/coordinator.mjs#L7) · [`submit(current, event, payload={})`](../docs/coordinator.mjs#L13)
- [engine.mjs](../docs/engine.mjs)
- [english.mjs](../docs/english.mjs) imports lexical.mjs
  - [`add(tag, words)`](../docs/english.mjs#L4) · [`verb(base, past, progressive, participle)`](../docs/english.mjs#L26) · [`lookupVerb(word)`](../docs/english.mjs#L55) · [`tagTokens(tokens)`](../docs/english.mjs#L56)
- [functions.mjs](../docs/functions.mjs) imports primitives.mjs, model.mjs, librarian.mjs, record-types.mjs, actions.mjs, lists.mjs, tags.mjs
  - [`op(arity, run)`](../docs/functions.mjs#L9) · [`analyze(book, text, created)`](../docs/functions.mjs#L10) · [`restore(book, data, preserveEntry)`](../docs/functions.mjs#L13) · [`location(book, id, start, place)`](../docs/functions.mjs#L18) · [`functions(now=primitives.now)`](../docs/functions.mjs#L22)
- [home.mjs](../docs/home.mjs)
  - [`hasHome()`](../docs/home.mjs#L3) · [`forgetHome()`](../docs/home.mjs#L6) · [`locate()`](../docs/home.mjs#L9) · [`fail()`](../docs/home.mjs#L11) · [`rememberHome()`](../docs/home.mjs#L20) · [`atHome()`](../docs/home.mjs#L23)
- [icons.mjs](../docs/icons.mjs)
  - [`icon(key)`](../docs/icons.mjs#L18)
- [index.html](../docs/index.html)
- [interpreter.mjs](../docs/interpreter.mjs) imports phrases.mjs, tokenize.mjs, english.mjs, when.mjs
  - [`upper(s)`](../docs/interpreter.mjs#L11) · [`placeName(s)`](../docs/interpreter.mjs#L12) · [`sentences(tokens, text)`](../docs/interpreter.mjs#L13) · [`flush()`](../docs/interpreter.mjs#L17) · [`splitClauses(sentence)`](../docs/interpreter.mjs#L35) · [`intent(text)`](../docs/interpreter.mjs#L41) · [`inspectClause(raw, now)`](../docs/interpreter.mjs#L68) · [`skip(reason)`](../docs/interpreter.mjs#L70) · [`interpret(text, now)`](../docs/interpreter.mjs#L124)
- [lexical.mjs](../docs/lexical.mjs) imports vocabulary.mjs
  - [`reading(word)`](../docs/lexical.mjs#L29)
- [librarian.mjs](../docs/librarian.mjs) imports model.mjs
  - [`cue(text)`](../docs/librarian.mjs#L12) · [`pending(book, now)`](../docs/librarian.mjs#L16) · [`running(book, now)`](../docs/librarian.mjs#L21) · [`observe(book, entry)`](../docs/librarian.mjs#L28) · [`segments(s, until=s.end)`](../docs/librarian.mjs#L55) · [`add(to, rest)`](../docs/librarian.mjs#L58) · [`reviewSession(book, id, now, answer)`](../docs/librarian.mjs#L71)
- [lists.mjs](../docs/lists.mjs)
  - [`newLists()`](../docs/lists.mjs#L13) · [`shelf(book, name)`](../docs/lists.mjs#L14)
- [manifest.webmanifest](../docs/manifest.webmanifest)
- [mark.svg](../docs/mark.svg)
- [model.mjs](../docs/model.mjs) imports lists.mjs, tags.mjs, primitives.mjs, record-types.mjs, protocol-engine.mjs, protocols.mjs
  - [`empty()`](../docs/model.mjs#L8) · [`pad(n)`](../docs/model.mjs#L9) · [`day(ms = Date.now())`](../docs/model.mjs#L10) · [`clock(ms)`](../docs/model.mjs#L14) · [`shift(date, offset)`](../docs/model.mjs#L18) · [`stamp(date, time)`](../docs/model.mjs#L23) · [`interval(date, start, end)`](../docs/model.mjs#L29) · [`find(book, kind, id)`](../docs/model.mjs#L33) · [`add(book, kind, text, fields = {})`](../docs/model.mjs#L36) · [`links(book, id)`](../docs/model.mjs#L40) · [`linked(book, entryId, part)`](../docs/model.mjs#L46) · [`describeWrite(book, kind, text, entryId, part)`](../docs/model.mjs#L49) · [`write(book, kind, text, entryId = null, part = null)`](../docs/model.mjs#L68) · [`complete(book, id)`](../docs/model.mjs#L71) · [`reopen(book, id)`](../docs/model.mjs#L77) · [`rename(book, kind, id, text)`](../docs/model.mjs#L83) · [`remove(book, kind, id)`](../docs/model.mjs#L96) · [`occupied(block)`](../docs/model.mjs#L111) · [`schedule(book, { id, text, taskId, start, end })`](../docs/model.mjs#L116) · [`validTime(t)`](../docs/model.mjs#L128) · [`validate(book)`](../docs/model.mjs#L129) · [`check(ok)`](../docs/model.mjs#L130) · [`validSession(s)`](../docs/model.mjs#L180)
- [night.js](../docs/night.js)
  - [`draw()`](../docs/night.js#L4) · [`rand()`](../docs/night.js#L13) · [`glow(x, y, r, color)`](../docs/night.js#L15) · [`xy(t, p)`](../docs/night.js#L40)
- [phrases.mjs](../docs/phrases.mjs) imports lexical.mjs, english.mjs
  - [`phrase(text)`](../docs/phrases.mjs#L11) · [`pastAction(text)`](../docs/phrases.mjs#L22)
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
  - [`dateFor(phrase, now, isPast)`](../docs/when.mjs#L19) · [`minuteCount(value, unit)`](../docs/when.mjs#L47) · [`parseClock(raw)`](../docs/when.mjs#L56) · [`rangeClocks(a, b, warnings)`](../docs/when.mjs#L69) · [`extractWhen(text, now, isPast)`](../docs/when.mjs#L87) · [`uncertain(value)`](../docs/when.mjs#L90)

## Offline tokenizer

[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.
