# Mobile Library

Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.

## Lists

All records share id, text, created, tags. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.

| Module | List | Additional fields | References |
|---|---|---|---|
| Diary | entries | question, reviewParts | blockId → blocks |
| Todo | tasks | routineId, routineDay, status, diaryManaged, trip, waitingSlot, conflict, part, plannedDay, plannedTime, minutes, location | routineId → routines, entryId → entries, durationEntryId → entries |
| Done | dones | part, plannedDay, plannedTime, minutes, location | entryId → entries, reportId → entries, taskId → tasks |
| Daily | routines | weekdays, everyDays, anchorDay, lastDay, paused, minutes, location, suggestTime, presetKey | — |
| Blocks | blocks | start, end, ghost, locationGhost, session | taskId → tasks, doneId → dones |

## Operations

[Function registry](../docs/functions.mjs) and [contracts](contracts.mjs)

| Function | Returns | Effect |
|---|---|---|
| `space.fill(book, payload, now)` | entry | Record elapsed time in Diary, Done and Timeline |
| `knowledge.save(book, payload)` | void | Validate and replace personal words and patterns |
| `daily.save(book, payload, now)` | Todos | Save a routine and generate due copies |
| `daily.starter(book, now)` | Todos | Install editable starter Dailies and generate their occurrences |
| `daily.generate(book, now)` | Todos | Project at most seven occurrences per Daily within fourteen days |
| `question.answer(book, payload, now)` | block or undefined | Resume a duration request by ID |
| `question.ask(entry, analysis)` | void | Retain duration questions or pending actions on the Diary entry |
| `review.dismiss(book, payload)` | void | Keep the writing and dismiss an action or the entire request |
| `review.resolve(entry, part)` | void | Remove an answered action from pending review |
| `clock.now()` | milliseconds | Reads local clock |
| `record.id()` | UUID | Allocates an identifier |
| `record.describe(book, kind, text, entryId, part)` | list, text, fields | Checks links and selects a shelf |
| `record.make(text, fields, id, created)` | record | Constructs without insertion |
| `record.update(record, fields)` | record | Applies fields in place |
| `record.timestamp(record, created)` | record | Sets creation time |
| `record.rename(book, kind, id, text)` | void | Updates matching titles and links |
| `record.remove(book, kind, id, now)` | void | Removes and detaches links or reopens Todo |
| `record.isLinkedType(kind)` | boolean | Checks allowed Diary destinations |
| `library.search(book)` | search function | Read-only lookup over a local snapshot |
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
| `todo.complete(book, id, now)` | Done | Ends any running session for this Todo and inserts Done |
| `todo.reopen(book, id)` | void | Reopens Todo and removes Done |
| `blocks.nextSuggestion(book, taskId, now)` | slot or null | Preview a compatible free gap without reserving it |
| `blocks.acceptSuggestion(book, payload, now)` | ghost block | Recheck availability and move or create a tentative block |
| `blocks.connections(book)` | snapshot lookup functions | Resolves sources, bullets and chronological blocks by ID |
| `blocks.needsTodo(block)` | boolean | Checks if a new block needs a Todo |
| `blocks.save(book, block, newTask, now)` | block | Adds or edits linked time and relocates displaced ghosts |
| `blocks.freeSlot(book, date, minutes, now)` | interval or null | Searches fixed day or seven dates |
| `session.cue(text)` | cue or undefined | Matches a session phrase |
| `session.control(book, id, command, now)` | block | Starts or finishes the selected session without a Diary entry |
| `session.observe(book, entry)` | block or undefined | Links successful Diary cues to the session block and updates session or breaks |
| `session.review(book, id, now, answer)` | void | Discards or confirms and logs work |
| `session.location(book, id, start, place)` | void | Updates matching active session |

## Events and protocols

[Ordered steps and argument bindings](../docs/protocols.mjs). A question mark marks a conditional step.

| Event | Workflow | Ordered calls | Result |
|---|---|---|---|
| space:fill | space.fill | clock.now → space.fill | entry |
| knowledge:save | knowledge.save | knowledge.save | void |
| nested | record.insert | record.describe → clock.now → record.id → record.make → list.add | inserted |
| nested | draft.apply | draft.check → draft.item → draft.details → draft.schedule? | item |
| review:dismiss | review.dismiss | review.dismiss | void |
| question:answer | question.answer | clock.now → question.answer | block |
| diary:submit | diary.capture | clock.now → session.cue → diary.analyze? → diary.automatic → record.insert → record.timestamp → question.ask → session.observe? → draft.capture? → diary.result | result |
| diary:explicit | diary.explicit | record.insert → record.isLinkedType → record.insert? | entry |
| diary:preview | diary.preview | diary.prepare | analysis |
| diary:approve | draft.accept | draft.apply → list.find → review.resolve | item |
| record:add | record.add | record.insert → tags.set | record |
| record:edit | record.edit | clock.now → diary.revise → record.rename → tags.set | revision |
| tags:set | tags.set | tags.set | item |
| tags:list | tags.list | tags.list | tags |
| daily:save | daily.save | clock.now → daily.save | copies |
| daily:starter | daily.starter | clock.now → daily.starter | copies |
| daily:generate | daily.generate | clock.now → daily.generate | copies |
| library:search | library.search | library.search | search |
| list:read | list.read | library.shelf → list.copy | items |
| record:remove | record.delete | clock.now → record.remove | void |
| diary:link | diary.link | record.rename → tags.set → record.insert → list.find → review.resolve | item |
| todo:complete | todo.complete | clock.now → todo.complete | done |
| todo:reopen | todo.reopen | todo.reopen | void |
| ghost:preview | blocks.nextSuggestion | clock.now → blocks.nextSuggestion | slot |
| ghost:move | blocks.acceptSuggestion | clock.now → blocks.acceptSuggestion | block |
| blocks:connections | blocks.connections | blocks.connections | index |
| blocks:save, timeline:save | blocks.save | clock.now → record.rename? → record.insert? → tags.set? → blocks.needsTodo → record.insert? → blocks.save → tags.set | block |
| blocks:free-slot, timeline:free-slot | blocks.freeSlot | blocks.freeSlot | slot |
| session:control | session.control | clock.now → session.control | block |
| session:review | session.review | clock.now → session.review | void |
| session:location | session.location | session.location | void |
| library:restore | library.restore | library.restore | void |

## Source directory

Named JavaScript functions and assigned function expressions in the mobile runtime, including private helpers. Links point to their definitions. Anonymous callbacks stay with their caller.

- [actions.mjs](../docs/actions.mjs) imports answers.mjs, blocks.mjs, blocks.mjs, model.mjs, primitives.mjs, when.mjs, interpreter.mjs, protocol-engine.mjs, protocols.mjs
  - [`key(text)`](../docs/actions.mjs#L11) · [`durationAction(book, previous, raw, created, entryId)`](../docs/actions.mjs#L14) · [`withoutPlaceholder(book, taskId)`](../docs/actions.mjs#L35) · [`prepare(book, raw, created, entryId=null, now=created)`](../docs/actions.mjs#L40) · [`automaticDrafts(analysis, now)`](../docs/actions.mjs#L108) · [`checkDraft(book, entryId, draft)`](../docs/actions.mjs#L113) · [`draftItem(book, entryId, {part,kind,text,matchId,durationFor})`](../docs/actions.mjs#L117) · [`draftDetails(item, draft)`](../docs/actions.mjs#L146) · [`draftSchedule(book, item, {kind,ghost,now,locationGhost}, range, id)`](../docs/actions.mjs#L159) · [`applyDraft(book, entryId, draft)`](../docs/actions.mjs#L174) · [`positionGhost(book, draft)`](../docs/actions.mjs#L178) · [`captureDrafts(book, entryId, drafts)`](../docs/actions.mjs#L187) · [`priority(d)`](../docs/actions.mjs#L190) · [`revise(book, kind, id, text, now)`](../docs/actions.mjs#L212)
- [activities.mjs](../docs/activities.mjs)
- [activity.mjs](../docs/activity.mjs) imports librarian.mjs
  - [`instant(value)`](../docs/activity.mjs#L4) · [`observations(data, from, until)`](../docs/activity.mjs#L10) · [`add(device, label, start, end=null)`](../docs/activity.mjs#L16) · [`assess(rows, blocks)`](../docs/activity.mjs#L33) · [`summary(rows)`](../docs/activity.mjs#L40)
- [answers.mjs](../docs/answers.mjs) imports model.mjs, blocks.mjs, when.mjs
  - [`waiting(book)`](../docs/answers.mjs#L5) · [`clarification(text, now)`](../docs/answers.mjs#L9) · [`matches(text, task)`](../docs/answers.mjs#L15) · [`words(s)`](../docs/answers.mjs#L16) · [`suggest(book, t, now)`](../docs/answers.mjs#L21) · [`answer(book, {id,entryId,minutes}, now)`](../docs/answers.mjs#L39)
- [app.mjs](../docs/app.mjs) imports threads.mjs, sky.mjs, spaces.mjs, knowledge.mjs, composer.mjs, daily.mjs, answers.mjs, coordinator.mjs, activity.mjs, tag-field.mjs, librarian.mjs, home.mjs, coordinator.mjs, tokenize.mjs, model.mjs, icons.mjs
  - [`$(s)`](../docs/app.mjs#L18) · [`countLabel(n, label, plural=label+'s')`](../docs/app.mjs#L25) · [`live()`](../docs/app.mjs#L29) · [`node(tag, cls, text)`](../docs/app.mjs#L30) · [`action(label, glyph, fn, cls)`](../docs/app.mjs#L36) · [`niceDate(key)`](../docs/app.mjs#L46) · [`relative(key)`](../docs/app.mjs#L49) · [`toast(text, label, fn, ms=5000)`](../docs/app.mjs#L55) · [`report(e)`](../docs/app.mjs#L67) · [`change(event, payload, message, after, keepDiary=false)`](../docs/app.mjs#L80) · [`sections()`](../docs/app.mjs#L113) · [`go(target, instant=false)`](../docs/app.mjs#L125) · [`diaryScroll(history)`](../docs/app.mjs#L138) · [`release(e)`](../docs/app.mjs#L170) · [`blockLabel(block)`](../docs/app.mjs#L199) · [`revealBlock(block)`](../docs/app.mjs#L203) · [`jumpBlock(block)`](../docs/app.mjs#L209) · [`captureMessage({auto,items})`](../docs/app.mjs#L216) · [`quietNotice()`](../docs/app.mjs#L226) · [`saveDiary(raw)`](../docs/app.mjs#L231) · [`preview(entry)`](../docs/app.mjs#L285) · [`inspect(entry)`](../docs/app.mjs#L288) · [`evidence(entry, analysis, draft, expanded)`](../docs/app.mjs#L295) · [`toggle(label, checked)`](../docs/app.mjs#L321) · [`durationText(n)`](../docs/app.mjs#L330) · [`review(entry, analysis, index=0, inspecting=false)`](../docs/app.mjs#L331) · [`selectedTodo()`](../docs/app.mjs#L372) · [`keep()`](../docs/app.mjs#L396) · [`update()`](../docs/app.mjs#L405) · [`paintSession(el, s, from, to, now, vertical=false)`](../docs/app.mjs#L462) · [`elapsed(ms)`](../docs/app.mjs#L472) · [`sessionLabel(s)`](../docs/app.mjs#L473) · [`sessionButton(b, now)`](../docs/app.mjs#L477) · [`refreshSessions(prompt=true)`](../docs/app.mjs#L491) · [`sessionSheet(b)`](../docs/app.mjs#L507) · [`answerSession(b, answer)`](../docs/app.mjs#L537) · [`editSession(b)`](../docs/app.mjs#L540) · [`local(label, t)`](../docs/app.mjs#L543) · [`read()`](../docs/app.mjs#L546) · [`homeSettings()`](../docs/app.mjs#L565) · [`locateSession(block)`](../docs/app.mjs#L584) · [`setMode(kind)`](../docs/app.mjs#L598) · [`resizeWriting()`](../docs/app.mjs#L608) · [`clearWriting()`](../docs/app.mjs#L612) · [`palette()`](../docs/app.mjs#L638) · [`nightly()`](../docs/app.mjs#L655) · [`reviewSpaces(key=day())`](../docs/app.mjs#L661) · [`strandsFor(container, text, tasks)`](../docs/app.mjs#L693) · [`highlight()`](../docs/app.mjs#L704) · [`previewLinks()`](../docs/app.mjs#L710) · [`show(title)`](../docs/app.mjs#L735) · [`knowledgeEditor()`](../docs/app.mjs#L750) · [`data()`](../docs/app.mjs#L763) · [`test()`](../docs/app.mjs#L764) · [`update()`](../docs/app.mjs#L792) · [`menu(container=null)`](../docs/app.mjs#L801) · [`dailyLabel(r)`](../docs/app.mjs#L855) · [`routines()`](../docs/app.mjs#L859) · [`starterSheet()`](../docs/app.mjs#L885) · [`routineEditor(r, source)`](../docs/app.mjs#L893) · [`recurrenceFields()`](../docs/app.mjs#L914) · [`recordLink(link, kind, id, date)`](../docs/app.mjs#L945) · [`searchSheet()`](../docs/app.mjs#L956) · [`update()`](../docs/app.mjs#L974) · [`more()`](../docs/app.mjs#L979) · [`browseTags()`](../docs/app.mjs#L998) · [`runDaily()`](../docs/app.mjs#L1011) · [`field(label, type, value='')`](../docs/app.mjs#L1016) · [`submit(label, fn, del, removeLabel='Remove')`](../docs/app.mjs#L1030) · [`actionLinks(item, showItem=true)`](../docs/app.mjs#L1042) · [`sourceLink(item)`](../docs/app.mjs#L1052) · [`blockSources(block)`](../docs/app.mjs#L1058) · [`suggestTime(taskId, existing)`](../docs/app.mjs#L1065) · [`edit(kind, record)`](../docs/app.mjs#L1079) · [`saved(result)`](../docs/app.mjs#L1127) · [`save()`](../docs/app.mjs#L1129) · [`remove()`](../docs/app.mjs#L1133) · [`editBlock(record=null, taskId=null, hour=null, draft=null, taskTags)`](../docs/app.mjs#L1140) · [`syncTitle()`](../docs/app.mjs#L1172) · [`overnight()`](../docs/app.mjs#L1187) · [`list(kind, records)`](../docs/app.mjs#L1216) · [`heightAt(time)`](../docs/app.mjs#L1294) · [`queueCenter()`](../docs/app.mjs#L1296) · [`positionNow()`](../docs/app.mjs#L1321) · [`timeline()`](../docs/app.mjs#L1329) · [`setDate(key, time)`](../docs/app.mjs#L1403) · [`render()`](../docs/app.mjs#L1414) · [`backups()`](../docs/app.mjs#L1431) · [`tick()`](../docs/app.mjs#L1469) · [`fit()`](../docs/app.mjs#L1499) · [`reviewActivity()`](../docs/app.mjs#L1526) · [`update()`](../docs/app.mjs#L1564) · [`placeLabel(b)`](../docs/app.mjs#L1590) · [`durationSheet(task)`](../docs/app.mjs#L1594) · [`pendingReview(entry)`](../docs/app.mjs#L1601) · [`questions(entry)`](../docs/app.mjs#L1609) · [`machineHistory(log=false)`](../docs/app.mjs#L1628) · [`enableDrag(btn, b)`](../docs/app.mjs#L1649)
- [blocks.mjs](../docs/blocks.mjs) imports places.mjs, model.mjs
  - [`intersects(block, {start,end})`](../docs/blocks.mjs#L4) · [`conflicts(book, range)`](../docs/blocks.mjs#L8) · [`freeSlot(book, date, minutes, now)`](../docs/blocks.mjs#L13) · [`suggestSlot(book, date, minutes, now, firstDay=0)`](../docs/blocks.mjs#L26) · [`ghostSlot(book, date, minutes, now)`](../docs/blocks.mjs#L37) · [`propose(book, task, now)`](../docs/blocks.mjs#L43) · [`reconsider(book, now)`](../docs/blocks.mjs#L47) · [`placeBlock(book, fields, now, ghost=false)`](../docs/blocks.mjs#L56) · [`needsTodo(fields)`](../docs/blocks.mjs#L75) · [`saveBlock(book, fields, newTask, now)`](../docs/blocks.mjs#L81) · [`connections(book)`](../docs/blocks.mjs#L113) · [`append(map, key, value)`](../docs/blocks.mjs#L119) · [`blocksFor(item)`](../docs/blocks.mjs#L135) · [`itemsFor(entry)`](../docs/blocks.mjs#L136) · [`itemFor(block)`](../docs/blocks.mjs#L137) · [`sourceFor(item)`](../docs/blocks.mjs#L138) · [`durationSourceFor(item)`](../docs/blocks.mjs#L139) · [`nextSuggestion(book, taskId, now)`](../docs/blocks.mjs#L146) · [`acceptSuggestion(book, {taskId,start,end}, now)`](../docs/blocks.mjs#L165)
- [composer.mjs](../docs/composer.mjs)
  - [`bindSend(writing, button, form)`](../docs/composer.mjs#L3) · [`keepWritingFocus(e)`](../docs/composer.mjs#L4) · [`send(e)`](../docs/composer.mjs#L9) · [`reset()`](../docs/composer.mjs#L38)
- [coordinator.mjs](../docs/coordinator.mjs) imports functions.mjs, protocol-engine.mjs, protocols.mjs, storage.mjs, storage.mjs, answers.mjs, blocks.mjs
  - [`createCoordinator({now,trace,configuration={workflows,events}}={})`](../docs/coordinator.mjs#L9) · [`execute(book, event, payload, at, trace)`](../docs/coordinator.mjs#L13) · [`now()`](../docs/coordinator.mjs#L14) · [`openBook()`](../docs/coordinator.mjs#L24) · [`submit(current, event, payload={})`](../docs/coordinator.mjs#L32)
- [daily.mjs](../docs/daily.mjs) imports model.mjs, tags.mjs, primitives.mjs, answers.mjs
  - [`elapsedDays(a, b)`](../docs/daily.mjs#L7) · [`validDay(value)`](../docs/daily.mjs#L8) · [`upcoming(routine, now)`](../docs/daily.mjs#L10) · [`plannedDates(book, routine, now)`](../docs/daily.mjs#L24) · [`due(book, routine, now)`](../docs/daily.mjs#L32) · [`generate(book, now)`](../docs/daily.mjs#L36) · [`repeatAfter(book, task, now)`](../docs/daily.mjs#L53) · [`storeRoutine(book, input, now)`](../docs/daily.mjs#L59) · [`saveRoutine(book, input, now)`](../docs/daily.mjs#L86) · [`installStarter(book, now)`](../docs/daily.mjs#L98)
- [engine.mjs](../docs/engine.mjs)
- [english.mjs](../docs/english.mjs) imports lexical.mjs
  - [`add(tag, words)`](../docs/english.mjs#L4) · [`verb(base, past, progressive, participle)`](../docs/english.mjs#L26) · [`lookupVerb(word)`](../docs/english.mjs#L57) · [`tagTokens(tokens)`](../docs/english.mjs#L58)
- [functions.mjs](../docs/functions.mjs) imports spaces.mjs, knowledge.mjs, search.mjs, reviews.mjs, daily.mjs, answers.mjs, primitives.mjs, model.mjs, librarian.mjs, record-types.mjs, blocks.mjs, actions.mjs, lists.mjs, tags.mjs
  - [`op(arity, run)`](../docs/functions.mjs#L16) · [`analyze(book, text, created)`](../docs/functions.mjs#L17) · [`restore(book, data, preserveEntry)`](../docs/functions.mjs#L20) · [`location(book, id, start, place)`](../docs/functions.mjs#L25) · [`functions(now=primitives.now)`](../docs/functions.mjs#L29)
- [home.mjs](../docs/home.mjs)
  - [`hasHome()`](../docs/home.mjs#L3) · [`forgetHome()`](../docs/home.mjs#L6) · [`locate()`](../docs/home.mjs#L9) · [`fail()`](../docs/home.mjs#L11) · [`rememberHome()`](../docs/home.mjs#L20) · [`atHome()`](../docs/home.mjs#L23)
- [icons.mjs](../docs/icons.mjs)
  - [`icon(key)`](../docs/icons.mjs#L18)
- [index.html](../docs/index.html)
- [interpreter.mjs](../docs/interpreter.mjs) imports knowledge.mjs, phrases.mjs, tokenize.mjs, english.mjs, when.mjs
  - [`upper(s)`](../docs/interpreter.mjs#L12) · [`placeName(s)`](../docs/interpreter.mjs#L13) · [`sentences(tokens, text)`](../docs/interpreter.mjs#L14) · [`flush()`](../docs/interpreter.mjs#L18) · [`takeLeadingTimes(text)`](../docs/interpreter.mjs#L36) · [`splitClauses(sentence, now, knowledge)`](../docs/interpreter.mjs#L48) · [`intent(text)`](../docs/interpreter.mjs#L63) · [`knownPlace(name, knowledge)`](../docs/interpreter.mjs#L90) · [`flexibleClause(text, now, knowledge)`](../docs/interpreter.mjs#L97) · [`inspectClause(raw, now, knowledge)`](../docs/interpreter.mjs#L133) · [`skip(reason)`](../docs/interpreter.mjs#L135) · [`inspectAction(raw, now, {kind,cue,review,personal}, action, leading, corrections, timing, tags)`](../docs/interpreter.mjs#L219) · [`interpret(text, now, source)`](../docs/interpreter.mjs#L273)
- [knowledge.mjs](../docs/knowledge.mjs)
  - [`clean(s)`](../docs/knowledge.mjs#L2) · [`key(s)`](../docs/knowledge.mjs#L3) · [`lines(text, label, limit, read)`](../docs/knowledge.mjs#L6) · [`fail(why)`](../docs/knowledge.mjs#L11) · [`compileKnowledge({words,patterns})`](../docs/knowledge.mjs#L16) · [`saveKnowledge(book, {words,patterns})`](../docs/knowledge.mjs#L52) · [`personalMatch({tags,rules,maxWords}, text)`](../docs/knowledge.mjs#L59)
- [lexical.mjs](../docs/lexical.mjs) imports vocabulary.mjs
  - [`reading(word)`](../docs/lexical.mjs#L29)
- [librarian.mjs](../docs/librarian.mjs) imports model.mjs
  - [`activityName(text)`](../docs/librarian.mjs#L5) · [`cue(text)`](../docs/librarian.mjs#L15) · [`pending(book, now)`](../docs/librarian.mjs#L20) · [`running(book, now)`](../docs/librarian.mjs#L25) · [`observe(book, entry, selectedId=null)`](../docs/librarian.mjs#L32) · [`controlSession(book, id, command, at)`](../docs/librarian.mjs#L68) · [`segments(s, until=s.end)`](../docs/librarian.mjs#L78) · [`add(to, rest)`](../docs/librarian.mjs#L81) · [`reviewSession(book, id, now, answer)`](../docs/librarian.mjs#L94)
- [lists.mjs](../docs/lists.mjs)
  - [`newLists()`](../docs/lists.mjs#L14) · [`shelf(book, name)`](../docs/lists.mjs#L15)
- [manifest.webmanifest](../docs/manifest.webmanifest)
- [mark.svg](../docs/mark.svg)
- [model.mjs](../docs/model.mjs) imports knowledge.mjs, lists.mjs, tags.mjs, primitives.mjs, record-types.mjs, protocol-engine.mjs, protocols.mjs
  - [`empty()`](../docs/model.mjs#L10) · [`pad(n)`](../docs/model.mjs#L11) · [`day(ms = Date.now())`](../docs/model.mjs#L12) · [`clock(ms)`](../docs/model.mjs#L16) · [`shift(date, offset)`](../docs/model.mjs#L20) · [`stamp(date, time)`](../docs/model.mjs#L25) · [`interval(date, start, end)`](../docs/model.mjs#L31) · [`find(book, kind, id)`](../docs/model.mjs#L35) · [`add(book, kind, text, fields = {})`](../docs/model.mjs#L38) · [`links(book, id)`](../docs/model.mjs#L42) · [`linked(book, entryId, part)`](../docs/model.mjs#L48) · [`describeWrite(book, kind, text, entryId, part)`](../docs/model.mjs#L51) · [`write(book, kind, text, entryId = null, part = null)`](../docs/model.mjs#L70) · [`stopSession(s, at)`](../docs/model.mjs#L75) · [`complete(book, id, at)`](../docs/model.mjs#L83) · [`reopen(book, id)`](../docs/model.mjs#L95) · [`rename(book, kind, id, text)`](../docs/model.mjs#L101) · [`remove(book, kind, id, now=Date.now())`](../docs/model.mjs#L119) · [`occupied(block)`](../docs/model.mjs#L149) · [`schedule(book, { id, text, taskId, start, end })`](../docs/model.mjs#L154) · [`validTime(t)`](../docs/model.mjs#L166) · [`validate(book)`](../docs/model.mjs#L167) · [`check(ok)`](../docs/model.mjs#L168) · [`validDate(value)`](../docs/model.mjs#L191) · [`validSession(s)`](../docs/model.mjs#L262)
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
- [reviews.mjs](../docs/reviews.mjs) imports model.mjs
  - [`rememberReview(entry, analysis)`](../docs/reviews.mjs#L5) · [`resolveReview(entry, part)`](../docs/reviews.mjs#L10) · [`dismiss(book, {entryId,part})`](../docs/reviews.mjs#L19)
- [search.mjs](../docs/search.mjs) imports lists.mjs, model.mjs
  - [`fold(value)`](../docs/search.mjs#L4) · [`searchIndex(book)`](../docs/search.mjs#L8)
- [sky.mjs](../docs/sky.mjs) imports spaces.mjs
  - [`fraction(id)`](../docs/sky.mjs#L4) · [`completedTags(book)`](../docs/sky.mjs#L11) · [`moonlight(now)`](../docs/sky.mjs#L23) · [`historyStars(graph, now)`](../docs/sky.mjs#L29) · [`starPosition(id, w, h, now, still=false)`](../docs/sky.mjs#L43) · [`horizon(ctx, w, h, phase)`](../docs/sky.mjs#L50) · [`starBirths()`](../docs/sky.mjs#L65) · [`sky(canvas, select)`](../docs/sky.mjs#L82) · [`flash(id)`](../docs/sky.mjs#L88) · [`paint()`](../docs/sky.mjs#L94) · [`update(book, enabled)`](../docs/sky.mjs#L180) · [`choose(name)`](../docs/sky.mjs#L187) · [`palette()`](../docs/sky.mjs#L194) · [`edges()`](../docs/sky.mjs#L195) · [`node(id)`](../docs/sky.mjs#L196) · [`group(id)`](../docs/sky.mjs#L197) · [`center(id)`](../docs/sky.mjs#L199) · [`tap(x, y)`](../docs/sky.mjs#L204) · [`nearestBlock(rects, center, top, bottom)`](../docs/sky.mjs#L218)
- [spaces.mjs](../docs/spaces.mjs) imports model.mjs, blocks.mjs
  - [`gaps(book, date, now)`](../docs/spaces.mjs#L5) · [`offer(end)`](../docs/spaces.mjs#L9) · [`fillGap(book, {text,start,end}, now)`](../docs/spaces.mjs#L25) · [`skyGraph(book)`](../docs/spaces.mjs#L39) · [`join(a, b)`](../docs/spaces.mjs#L43)
- [storage.mjs](../docs/storage.mjs) imports lists.mjs, model.mjs
  - [`connect()`](../docs/storage.mjs#L5) · [`transaction(key, run, mode='readwrite')`](../docs/storage.mjs#L18) · [`snapshot(value)`](../docs/storage.mjs#L31) · [`access()`](../docs/storage.mjs#L32) · [`enqueue(current, job)`](../docs/storage.mjs#L41) · [`differences(before, after)`](../docs/storage.mjs#L53) · [`advance(dispatch)`](../docs/storage.mjs#L75) · [`range(name)`](../docs/storage.mjs#L101) · [`history(name='history')`](../docs/storage.mjs#L102) · [`clearLog()`](../docs/storage.mjs#L109)
- [style.css](../docs/style.css)
- [sw.js](../docs/sw.js)
- [tag-field.mjs](../docs/tag-field.mjs)
  - [`tagField(field, record)`](../docs/tag-field.mjs#L1)
- [tags.mjs](../docs/tags.mjs) imports lists.mjs, primitives.mjs
  - [`normalizeTags(values)`](../docs/tags.mjs#L6) · [`setTags(book, kind, id, values)`](../docs/tags.mjs#L17) · [`listTags(book)`](../docs/tags.mjs#L22)
- [threads.mjs](../docs/threads.mjs)
  - [`threads(strip, sky, showBlock)`](../docs/threads.mjs#L4) · [`refresh()`](../docs/threads.mjs#L11) · [`index(on)`](../docs/threads.mjs#L14) · [`measure(item, origin, clips)`](../docs/threads.mjs#L33) · [`draw()`](../docs/threads.mjs#L40) · [`point(record)`](../docs/threads.mjs#L51) · [`nearest(page)`](../docs/threads.mjs#L88) · [`reveal(item)`](../docs/threads.mjs#L101) · [`fade()`](../docs/threads.mjs#L107) · [`follow(id, source)`](../docs/threads.mjs#L111) · [`start(page, id)`](../docs/threads.mjs#L141) · [`center(id)`](../docs/threads.mjs#L142)
- [tokenize.mjs](../docs/tokenize.mjs) imports engine.mjs
  - [`fallback(text)`](../docs/tokenize.mjs#L13) · [`tokenize(text)`](../docs/tokenize.mjs#L27)
- [touch.png](../docs/touch.png)
- [vocabulary.mjs](../docs/vocabulary.mjs)
- [when.mjs](../docs/when.mjs) imports model.mjs, english.mjs
  - [`dateFor(phrase, now, isPast)`](../docs/when.mjs#L18) · [`minuteCount(value, unit)`](../docs/when.mjs#L46) · [`parseClock(raw)`](../docs/when.mjs#L58) · [`rangeClocks(a, b, warnings)`](../docs/when.mjs#L71) · [`extractWhen(text, now, isPast)`](../docs/when.mjs#L89) · [`uncertain(value)`](../docs/when.mjs#L92) · [`followUpMinutes(raw, now)`](../docs/when.mjs#L188)

## Offline tokenizer

[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.
