# Mobile Library

Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.

## Lists

All records share id, text, created, tags. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.

| Module | List | Additional fields | References |
|---|---|---|---|
| Diary | entries | question | — |
| Todo | tasks | status, diaryManaged, trip, waitingSlot, conflict, part, plannedDay, plannedTime, minutes, location | entryId → entries, durationEntryId → entries |
| Done | dones | part, plannedDay, plannedTime, minutes, location | entryId → entries, reportId → entries, taskId → tasks |
| Blocks | blocks | start, end, ghost, locationGhost, session | taskId → tasks, doneId → dones |

## Operations

[Function registry](../docs/functions.mjs) and [contracts](contracts.mjs)

| Function | Returns | Effect |
|---|---|---|
| `question.answer(book, payload, now)` | block or undefined | Resume a duration request by ID |
| `question.ask(entry, analysis)` | void | Keep an unresolved follow-up on its source |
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
| question:answer | question.answer | clock.now → question.answer | block |
| diary:submit | diary.capture | clock.now → session.cue → diary.analyze? → diary.automatic → record.insert → record.timestamp → question.ask → session.observe? → draft.capture? → diary.result | result |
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

- [actions.mjs](../docs/actions.mjs) imports answers.mjs, blocks.mjs, blocks.mjs, model.mjs, primitives.mjs, when.mjs, interpreter.mjs, protocol-engine.mjs, protocols.mjs
  - [`key(text)`](../docs/actions.mjs#L11) · [`durationAction(book, previous, raw, created, entryId)`](../docs/actions.mjs#L14) · [`withoutPlaceholder(book, taskId)`](../docs/actions.mjs#L35) · [`prepare(book, raw, created, entryId=null, now=created)`](../docs/actions.mjs#L40) · [`automaticDrafts(analysis, now)`](../docs/actions.mjs#L105) · [`checkDraft(book, entryId, draft)`](../docs/actions.mjs#L110) · [`draftItem(book, entryId, {part,kind,text,matchId,durationFor})`](../docs/actions.mjs#L114) · [`draftDetails(item, draft)`](../docs/actions.mjs#L143) · [`draftSchedule(book, item, {kind,ghost,now,locationGhost}, range, id)`](../docs/actions.mjs#L156) · [`applyDraft(book, entryId, draft)`](../docs/actions.mjs#L171) · [`positionGhost(book, draft)`](../docs/actions.mjs#L175) · [`captureDrafts(book, entryId, drafts)`](../docs/actions.mjs#L184) · [`priority(d)`](../docs/actions.mjs#L187) · [`revise(book, kind, id, text, now)`](../docs/actions.mjs#L209)
- [activities.mjs](../docs/activities.mjs)
- [activity.mjs](../docs/activity.mjs) imports librarian.mjs
  - [`instant(value)`](../docs/activity.mjs#L4) · [`observations(data, from, until)`](../docs/activity.mjs#L10) · [`add(device, label, start, end=null)`](../docs/activity.mjs#L16) · [`assess(rows, blocks)`](../docs/activity.mjs#L33) · [`summary(rows)`](../docs/activity.mjs#L40)
- [answers.mjs](../docs/answers.mjs) imports model.mjs, blocks.mjs, when.mjs
  - [`waiting(book)`](../docs/answers.mjs#L5) · [`clarification(text, now)`](../docs/answers.mjs#L9) · [`matches(text, task)`](../docs/answers.mjs#L15) · [`words(s)`](../docs/answers.mjs#L16) · [`suggest(book, t, now)`](../docs/answers.mjs#L21) · [`answer(book, {id,entryId,minutes}, now)`](../docs/answers.mjs#L39)
- [app.mjs](../docs/app.mjs) imports answers.mjs, coordinator.mjs, activity.mjs, tag-field.mjs, librarian.mjs, home.mjs, coordinator.mjs, tokenize.mjs, model.mjs, icons.mjs
  - [`$(s)`](../docs/app.mjs#L12) · [`countLabel(n, label, plural=label+'s')`](../docs/app.mjs#L17) · [`live()`](../docs/app.mjs#L21) · [`node(tag, cls, text)`](../docs/app.mjs#L22) · [`action(label, glyph, fn, cls)`](../docs/app.mjs#L28) · [`niceDate(key)`](../docs/app.mjs#L38) · [`relative(key)`](../docs/app.mjs#L41) · [`toast(text, label, fn, ms=5000)`](../docs/app.mjs#L47) · [`report(e)`](../docs/app.mjs#L59) · [`change(event, payload, message, after, keepDiary=false)`](../docs/app.mjs#L72) · [`sections()`](../docs/app.mjs#L105) · [`go(target, instant=false)`](../docs/app.mjs#L118) · [`diaryScroll(history)`](../docs/app.mjs#L127) · [`release(e)`](../docs/app.mjs#L158) · [`blockLabel(block)`](../docs/app.mjs#L187) · [`revealBlock(block)`](../docs/app.mjs#L191) · [`jumpBlock(block)`](../docs/app.mjs#L197) · [`captureMessage({auto,items})`](../docs/app.mjs#L204) · [`quietNotice()`](../docs/app.mjs#L214) · [`saveDiary(raw)`](../docs/app.mjs#L219) · [`preview(entry)`](../docs/app.mjs#L273) · [`inspect(entry)`](../docs/app.mjs#L276) · [`evidence(entry, analysis, draft, expanded)`](../docs/app.mjs#L283) · [`toggle(label, checked)`](../docs/app.mjs#L309) · [`durationText(n)`](../docs/app.mjs#L318) · [`review(entry, analysis, index=0, inspecting=false)`](../docs/app.mjs#L319) · [`update()`](../docs/app.mjs#L370) · [`paintSession(el, s, from, to, now, vertical=false)`](../docs/app.mjs#L425) · [`elapsed(ms)`](../docs/app.mjs#L435) · [`sessionLabel(s)`](../docs/app.mjs#L436) · [`sessionButton(b, now)`](../docs/app.mjs#L440) · [`refreshSessions(prompt=true)`](../docs/app.mjs#L454) · [`sessionSheet(b)`](../docs/app.mjs#L470) · [`answerSession(b, answer)`](../docs/app.mjs#L497) · [`editSession(b)`](../docs/app.mjs#L500) · [`local(label, t)`](../docs/app.mjs#L503) · [`read()`](../docs/app.mjs#L506) · [`homeSettings()`](../docs/app.mjs#L525) · [`locateSession(block)`](../docs/app.mjs#L544) · [`setMode(kind)`](../docs/app.mjs#L558) · [`resizeWriting()`](../docs/app.mjs#L568) · [`clearWriting()`](../docs/app.mjs#L572) · [`strandsFor(container, text, tasks)`](../docs/app.mjs#L582) · [`highlight()`](../docs/app.mjs#L593) · [`previewLinks()`](../docs/app.mjs#L599) · [`show(title)`](../docs/app.mjs#L628) · [`menu()`](../docs/app.mjs#L643) · [`field(label, type, value='')`](../docs/app.mjs#L681) · [`submit(label, fn, del, removeLabel='Remove')`](../docs/app.mjs#L695) · [`actionLinks(item, showItem=true)`](../docs/app.mjs#L707) · [`sourceLink(item)`](../docs/app.mjs#L717) · [`blockSources(block)`](../docs/app.mjs#L723) · [`edit(kind, record)`](../docs/app.mjs#L730) · [`saved(result)`](../docs/app.mjs#L768) · [`save()`](../docs/app.mjs#L770) · [`remove()`](../docs/app.mjs#L774) · [`editBlock(record=null, taskId=null, hour=null, draft=null, taskTags)`](../docs/app.mjs#L781) · [`syncTitle()`](../docs/app.mjs#L810) · [`overnight()`](../docs/app.mjs#L825) · [`list(kind, records)`](../docs/app.mjs#L853) · [`heightAt(time)`](../docs/app.mjs#L920) · [`positionNow()`](../docs/app.mjs#L921) · [`timeline()`](../docs/app.mjs#L929) · [`setDate(key, time)`](../docs/app.mjs#L997) · [`render()`](../docs/app.mjs#L1008) · [`backups()`](../docs/app.mjs#L1019) · [`tick()`](../docs/app.mjs#L1057) · [`fit()`](../docs/app.mjs#L1084) · [`reviewActivity()`](../docs/app.mjs#L1110) · [`update()`](../docs/app.mjs#L1148) · [`placeLabel(b)`](../docs/app.mjs#L1174) · [`durationSheet(task)`](../docs/app.mjs#L1178) · [`questions(entry)`](../docs/app.mjs#L1185) · [`machineHistory(log=false)`](../docs/app.mjs#L1200) · [`enableDrag(btn, b)`](../docs/app.mjs#L1221)
- [blocks.mjs](../docs/blocks.mjs) imports places.mjs, model.mjs
  - [`intersects(block, {start,end})`](../docs/blocks.mjs#L4) · [`conflicts(book, range)`](../docs/blocks.mjs#L8) · [`freeSlot(book, date, minutes, now)`](../docs/blocks.mjs#L13) · [`suggestSlot(book, date, minutes, now, firstDay=0)`](../docs/blocks.mjs#L26) · [`ghostSlot(book, date, minutes, now)`](../docs/blocks.mjs#L37) · [`propose(book, task, now)`](../docs/blocks.mjs#L43) · [`reconsider(book, now)`](../docs/blocks.mjs#L47) · [`placeBlock(book, fields, now, ghost=false)`](../docs/blocks.mjs#L56) · [`needsTodo(fields)`](../docs/blocks.mjs#L75) · [`saveBlock(book, fields, newTask, now)`](../docs/blocks.mjs#L81) · [`connections(book)`](../docs/blocks.mjs#L113) · [`append(map, key, value)`](../docs/blocks.mjs#L119) · [`blocksFor(item)`](../docs/blocks.mjs#L135) · [`itemsFor(entry)`](../docs/blocks.mjs#L136) · [`itemFor(block)`](../docs/blocks.mjs#L137) · [`sourceFor(item)`](../docs/blocks.mjs#L138) · [`durationSourceFor(item)`](../docs/blocks.mjs#L139)
- [coordinator.mjs](../docs/coordinator.mjs) imports functions.mjs, protocol-engine.mjs, protocols.mjs, storage.mjs, storage.mjs, answers.mjs, blocks.mjs
  - [`createCoordinator({now,trace,configuration={workflows,events}}={})`](../docs/coordinator.mjs#L9) · [`execute(book, event, payload, at, trace)`](../docs/coordinator.mjs#L13) · [`now()`](../docs/coordinator.mjs#L14) · [`openBook()`](../docs/coordinator.mjs#L24) · [`submit(current, event, payload={})`](../docs/coordinator.mjs#L32)
- [engine.mjs](../docs/engine.mjs)
- [english.mjs](../docs/english.mjs) imports lexical.mjs
  - [`add(tag, words)`](../docs/english.mjs#L4) · [`verb(base, past, progressive, participle)`](../docs/english.mjs#L26) · [`lookupVerb(word)`](../docs/english.mjs#L57) · [`tagTokens(tokens)`](../docs/english.mjs#L58)
- [functions.mjs](../docs/functions.mjs) imports answers.mjs, primitives.mjs, model.mjs, librarian.mjs, record-types.mjs, blocks.mjs, actions.mjs, lists.mjs, tags.mjs
  - [`op(arity, run)`](../docs/functions.mjs#L11) · [`analyze(book, text, created)`](../docs/functions.mjs#L12) · [`restore(book, data, preserveEntry)`](../docs/functions.mjs#L15) · [`location(book, id, start, place)`](../docs/functions.mjs#L20) · [`functions(now=primitives.now)`](../docs/functions.mjs#L24)
- [home.mjs](../docs/home.mjs)
  - [`hasHome()`](../docs/home.mjs#L3) · [`forgetHome()`](../docs/home.mjs#L6) · [`locate()`](../docs/home.mjs#L9) · [`fail()`](../docs/home.mjs#L11) · [`rememberHome()`](../docs/home.mjs#L20) · [`atHome()`](../docs/home.mjs#L23)
- [icons.mjs](../docs/icons.mjs)
  - [`icon(key)`](../docs/icons.mjs#L18)
- [index.html](../docs/index.html)
- [interpreter.mjs](../docs/interpreter.mjs) imports phrases.mjs, tokenize.mjs, english.mjs, when.mjs
  - [`upper(s)`](../docs/interpreter.mjs#L11) · [`placeName(s)`](../docs/interpreter.mjs#L12) · [`sentences(tokens, text)`](../docs/interpreter.mjs#L13) · [`flush()`](../docs/interpreter.mjs#L17) · [`takeLeadingTimes(text)`](../docs/interpreter.mjs#L35) · [`splitClauses(sentence)`](../docs/interpreter.mjs#L47) · [`intent(text)`](../docs/interpreter.mjs#L54) · [`inspectClause(raw, now)`](../docs/interpreter.mjs#L81) · [`skip(reason)`](../docs/interpreter.mjs#L83) · [`inspectAction(raw, now, {kind,cue,review}, action, leading, corrections)`](../docs/interpreter.mjs#L119) · [`interpret(text, now)`](../docs/interpreter.mjs#L159)
- [lexical.mjs](../docs/lexical.mjs) imports vocabulary.mjs
  - [`reading(word)`](../docs/lexical.mjs#L29)
- [librarian.mjs](../docs/librarian.mjs) imports model.mjs
  - [`activityName(text)`](../docs/librarian.mjs#L5) · [`cue(text)`](../docs/librarian.mjs#L15) · [`pending(book, now)`](../docs/librarian.mjs#L20) · [`running(book, now)`](../docs/librarian.mjs#L25) · [`observe(book, entry)`](../docs/librarian.mjs#L32) · [`segments(s, until=s.end)`](../docs/librarian.mjs#L69) · [`add(to, rest)`](../docs/librarian.mjs#L72) · [`reviewSession(book, id, now, answer)`](../docs/librarian.mjs#L85)
- [lists.mjs](../docs/lists.mjs)
  - [`newLists()`](../docs/lists.mjs#L13) · [`shelf(book, name)`](../docs/lists.mjs#L14)
- [manifest.webmanifest](../docs/manifest.webmanifest)
- [mark.svg](../docs/mark.svg)
- [model.mjs](../docs/model.mjs) imports lists.mjs, tags.mjs, primitives.mjs, record-types.mjs, protocol-engine.mjs, protocols.mjs
  - [`empty()`](../docs/model.mjs#L9) · [`pad(n)`](../docs/model.mjs#L10) · [`day(ms = Date.now())`](../docs/model.mjs#L11) · [`clock(ms)`](../docs/model.mjs#L15) · [`shift(date, offset)`](../docs/model.mjs#L19) · [`stamp(date, time)`](../docs/model.mjs#L24) · [`interval(date, start, end)`](../docs/model.mjs#L30) · [`find(book, kind, id)`](../docs/model.mjs#L34) · [`add(book, kind, text, fields = {})`](../docs/model.mjs#L37) · [`links(book, id)`](../docs/model.mjs#L41) · [`linked(book, entryId, part)`](../docs/model.mjs#L47) · [`describeWrite(book, kind, text, entryId, part)`](../docs/model.mjs#L50) · [`write(book, kind, text, entryId = null, part = null)`](../docs/model.mjs#L69) · [`complete(book, id)`](../docs/model.mjs#L72) · [`reopen(book, id)`](../docs/model.mjs#L80) · [`rename(book, kind, id, text)`](../docs/model.mjs#L86) · [`remove(book, kind, id, now=Date.now())`](../docs/model.mjs#L101) · [`occupied(block)`](../docs/model.mjs#L127) · [`schedule(book, { id, text, taskId, start, end })`](../docs/model.mjs#L132) · [`validTime(t)`](../docs/model.mjs#L144) · [`validate(book)`](../docs/model.mjs#L145) · [`check(ok)`](../docs/model.mjs#L146) · [`validSession(s)`](../docs/model.mjs#L215)
- [night.js](../docs/night.js)
  - [`draw()`](../docs/night.js#L4) · [`rand()`](../docs/night.js#L13) · [`glow(x, y, r, color)`](../docs/night.js#L15) · [`xy(t, p)`](../docs/night.js#L40)
- [phrases.mjs](../docs/phrases.mjs) imports lexical.mjs, english.mjs
  - [`phrase(text)`](../docs/phrases.mjs#L11) · [`pastAction(text)`](../docs/phrases.mjs#L22) · [`planParts(action)`](../docs/phrases.mjs#L36)
- [places.mjs](../docs/places.mjs) imports activities.mjs, model.mjs
  - [`clean(s)`](../docs/places.mjs#L4) · [`placeFor(task)`](../docs/places.mjs#L6) · [`regularities(book)`](../docs/places.mjs#L14) · [`locatedSlot(book, task, now, search)`](../docs/places.mjs#L36)
- [primitives.mjs](../docs/primitives.mjs)
  - [`now()`](../docs/primitives.mjs#L2) · [`id()`](../docs/primitives.mjs#L3) · [`copy(list)`](../docs/primitives.mjs#L4) · [`add(list, value)`](../docs/primitives.mjs#L7) · [`find(list, key, value)`](../docs/primitives.mjs#L11) · [`update(record, fields)`](../docs/primitives.mjs#L16) · [`remove(list, key, value)`](../docs/primitives.mjs#L19) · [`makeRecord(text, fields, identifier, created)`](../docs/primitives.mjs#L24) · [`record(text, fields = {})`](../docs/primitives.mjs#L29) · [`move(source, destination, key, value)`](../docs/primitives.mjs#L34) · [`del(list, key, value)`](../docs/primitives.mjs#L39)
- [protocol-engine.mjs](../docs/protocol-engine.mjs)
  - [`own(object, key)`](../docs/protocol-engine.mjs#L3) · [`safe(key)`](../docs/protocol-engine.mjs#L4) · [`reference(path, known)`](../docs/protocol-engine.mjs#L5) · [`valueReader(spec, known)`](../docs/protocol-engine.mjs#L11) · [`compileProtocols({workflows,events}, operations, trace)`](../docs/protocol-engine.mjs#L19) · [`compile(name)`](../docs/protocol-engine.mjs#L21) · [`run(...args)`](../docs/protocol-engine.mjs#L59) · [`run(name, ...args)`](../docs/protocol-engine.mjs#L78) · [`dispatch(event, book, payload={})`](../docs/protocol-engine.mjs#L82)
- [protocols.mjs](../docs/protocols.mjs)
  - [`ref(path)`](../docs/protocols.mjs#L4) · [`step(op, args, as, condition={})`](../docs/protocols.mjs#L5) · [`call(name, args, as, condition={})`](../docs/protocols.mjs#L6) · [`event(steps, result)`](../docs/protocols.mjs#L7) · [`p(key)`](../docs/protocols.mjs#L8)
- [record-types.mjs](../docs/record-types.mjs) imports lists.mjs
- [storage.mjs](../docs/storage.mjs) imports model.mjs
  - [`connect()`](../docs/storage.mjs#L4) · [`transaction(key, run, mode='readwrite')`](../docs/storage.mjs#L17) · [`snapshot(value)`](../docs/storage.mjs#L30) · [`access()`](../docs/storage.mjs#L31) · [`enqueue(current, job)`](../docs/storage.mjs#L40) · [`differences(before, after)`](../docs/storage.mjs#L52) · [`advance(dispatch)`](../docs/storage.mjs#L74) · [`range(name)`](../docs/storage.mjs#L98) · [`history(name='history')`](../docs/storage.mjs#L99) · [`clearLog()`](../docs/storage.mjs#L106)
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
  - [`dateFor(phrase, now, isPast)`](../docs/when.mjs#L18) · [`minuteCount(value, unit)`](../docs/when.mjs#L46) · [`parseClock(raw)`](../docs/when.mjs#L58) · [`rangeClocks(a, b, warnings)`](../docs/when.mjs#L71) · [`extractWhen(text, now, isPast)`](../docs/when.mjs#L89) · [`uncertain(value)`](../docs/when.mjs#L92) · [`followUpMinutes(raw, now)`](../docs/when.mjs#L188)

## Offline tokenizer

[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.
