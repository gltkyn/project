# Mobile Library

Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.

## Lists

All records share id, text, created, tags. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.

| Module | List | Additional fields | References |
|---|---|---|---|
| Diary | entries | question, reviewParts | blockId → blocks |
| Todo | tasks | routineId, routineDay, status, diaryManaged, trip, waitingSlot, conflict, part, plannedDay, plannedTime, minutes, location | routineId → routines, entryId → entries, durationEntryId → entries |
| Done | dones | part, plannedDay, plannedTime, minutes, location | entryId → entries, reportId → entries, taskId → tasks |
| Daily | routines | weekdays, everyDays, anchorDay, lastDay, paused, minutes, location, suggestTime, presetKey, part | entryId → entries |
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

- [actions.mjs](../docs/actions.mjs) imports daily.mjs, answers.mjs, blocks.mjs, blocks.mjs, model.mjs, primitives.mjs, when.mjs, interpreter.mjs, protocol-engine.mjs, protocols.mjs
  - [`key(text)`](../docs/actions.mjs#L12) · [`durationAction(book, previous, raw, created, entryId)`](../docs/actions.mjs#L15) · [`withoutPlaceholder(book, taskId)`](../docs/actions.mjs#L36) · [`prepare(book, raw, created, entryId=null, now=created)`](../docs/actions.mjs#L41) · [`automaticDrafts(analysis, now)`](../docs/actions.mjs#L115) · [`checkDraft(book, entryId, draft)`](../docs/actions.mjs#L120) · [`draftItem(book, entryId, draft)`](../docs/actions.mjs#L124) · [`draftDetails(item, draft)`](../docs/actions.mjs#L155) · [`draftSchedule(book, item, {kind,ghost,now,locationGhost}, range, id)`](../docs/actions.mjs#L169) · [`applyDraft(book, entryId, draft)`](../docs/actions.mjs#L184) · [`positionGhost(book, draft)`](../docs/actions.mjs#L188) · [`captureDrafts(book, entryId, drafts)`](../docs/actions.mjs#L197) · [`priority(d)`](../docs/actions.mjs#L200) · [`revise(book, kind, id, text, now)`](../docs/actions.mjs#L222)
- [activities.mjs](../docs/activities.mjs)
- [activity.mjs](../docs/activity.mjs) imports librarian.mjs
  - [`instant(value)`](../docs/activity.mjs#L4) · [`observations(data, from, until)`](../docs/activity.mjs#L10) · [`add(device, label, start, end=null)`](../docs/activity.mjs#L16) · [`assess(rows, blocks)`](../docs/activity.mjs#L33) · [`summary(rows)`](../docs/activity.mjs#L40)
- [answers.mjs](../docs/answers.mjs) imports model.mjs, blocks.mjs, when.mjs
  - [`waiting(book)`](../docs/answers.mjs#L5) · [`clarification(text, now)`](../docs/answers.mjs#L9) · [`matches(text, task)`](../docs/answers.mjs#L15) · [`words(s)`](../docs/answers.mjs#L16) · [`suggest(book, t, now)`](../docs/answers.mjs#L21) · [`answer(book, {id,entryId,minutes}, now)`](../docs/answers.mjs#L39)
- [app.mjs](../docs/app.mjs) imports threads.mjs, sky.mjs, spaces.mjs, knowledge.mjs, composer.mjs, daily.mjs, answers.mjs, coordinator.mjs, activity.mjs, tag-field.mjs, librarian.mjs, home.mjs, coordinator.mjs, tokenize.mjs, model.mjs, icons.mjs
  - [`$(s)`](../docs/app.mjs#L18) · [`countLabel(n, label, plural=label+'s')`](../docs/app.mjs#L25) · [`live()`](../docs/app.mjs#L29) · [`node(tag, cls, text)`](../docs/app.mjs#L30) · [`action(label, glyph, fn, cls)`](../docs/app.mjs#L36) · [`niceDate(key)`](../docs/app.mjs#L46) · [`relative(key)`](../docs/app.mjs#L49) · [`toast(text, label, fn, ms=5000)`](../docs/app.mjs#L55) · [`report(e)`](../docs/app.mjs#L67) · [`change(event, payload, message, after, keepDiary=false)`](../docs/app.mjs#L80) · [`sections()`](../docs/app.mjs#L113) · [`go(target, instant=false)`](../docs/app.mjs#L125) · [`diaryScroll(history)`](../docs/app.mjs#L138) · [`release(e)`](../docs/app.mjs#L170) · [`blockLabel(block)`](../docs/app.mjs#L199) · [`revealBlock(block)`](../docs/app.mjs#L203) · [`jumpBlock(block)`](../docs/app.mjs#L209) · [`captureMessage({auto,items})`](../docs/app.mjs#L216) · [`quietNotice()`](../docs/app.mjs#L231) · [`saveDiary(raw)`](../docs/app.mjs#L236) · [`preview(entry)`](../docs/app.mjs#L294) · [`inspect(entry)`](../docs/app.mjs#L297) · [`evidence(entry, analysis, draft, expanded)`](../docs/app.mjs#L304) · [`toggle(label, checked)`](../docs/app.mjs#L330) · [`durationText(n)`](../docs/app.mjs#L339) · [`review(entry, analysis, index=0, inspecting=false)`](../docs/app.mjs#L340) · [`selectedTodo()`](../docs/app.mjs#L382) · [`keep()`](../docs/app.mjs#L406) · [`update()`](../docs/app.mjs#L415) · [`paintSession(el, s, from, to, now, vertical=false)`](../docs/app.mjs#L472) · [`elapsed(ms)`](../docs/app.mjs#L482) · [`sessionLabel(s)`](../docs/app.mjs#L483) · [`sessionButton(b, now)`](../docs/app.mjs#L487) · [`refreshSessions(prompt=true)`](../docs/app.mjs#L501) · [`sessionSheet(b)`](../docs/app.mjs#L517) · [`answerSession(b, answer)`](../docs/app.mjs#L547) · [`editSession(b)`](../docs/app.mjs#L550) · [`local(label, t)`](../docs/app.mjs#L553) · [`read()`](../docs/app.mjs#L556) · [`homeSettings()`](../docs/app.mjs#L575) · [`locateSession(block)`](../docs/app.mjs#L594) · [`setMode(kind)`](../docs/app.mjs#L608) · [`resizeWriting()`](../docs/app.mjs#L618) · [`clearWriting()`](../docs/app.mjs#L622) · [`palette()`](../docs/app.mjs#L648) · [`nightly()`](../docs/app.mjs#L665) · [`reviewSpaces(key=day())`](../docs/app.mjs#L671) · [`strandsFor(container, text, tasks)`](../docs/app.mjs#L703) · [`highlight()`](../docs/app.mjs#L714) · [`previewLinks()`](../docs/app.mjs#L720) · [`show(title)`](../docs/app.mjs#L745) · [`knowledgeEditor()`](../docs/app.mjs#L760) · [`data()`](../docs/app.mjs#L773) · [`test()`](../docs/app.mjs#L774) · [`update()`](../docs/app.mjs#L802) · [`menu(container=null)`](../docs/app.mjs#L811) · [`dailyLabel(r)`](../docs/app.mjs#L865) · [`routines()`](../docs/app.mjs#L869) · [`starterSheet()`](../docs/app.mjs#L895) · [`reviewDaily(entry, analysis, index, inspecting)`](../docs/app.mjs#L903) · [`routineEditor(r, source, reviewing)`](../docs/app.mjs#L908) · [`recurrenceFields()`](../docs/app.mjs#L929) · [`payload()`](../docs/app.mjs#L951) · [`recordLink(link, kind, id, date)`](../docs/app.mjs#L982) · [`searchSheet()`](../docs/app.mjs#L993) · [`update()`](../docs/app.mjs#L1011) · [`more()`](../docs/app.mjs#L1016) · [`browseTags()`](../docs/app.mjs#L1035) · [`runDaily()`](../docs/app.mjs#L1048) · [`field(label, type, value='')`](../docs/app.mjs#L1053) · [`submit(label, fn, del, removeLabel='Remove')`](../docs/app.mjs#L1067) · [`actionLinks(item, showItem=true)`](../docs/app.mjs#L1079) · [`sourceLink(item)`](../docs/app.mjs#L1090) · [`blockSources(block)`](../docs/app.mjs#L1096) · [`suggestTime(taskId, existing)`](../docs/app.mjs#L1103) · [`edit(kind, record)`](../docs/app.mjs#L1117) · [`saved(result)`](../docs/app.mjs#L1165) · [`save()`](../docs/app.mjs#L1167) · [`remove()`](../docs/app.mjs#L1171) · [`editBlock(record=null, taskId=null, hour=null, draft=null, taskTags)`](../docs/app.mjs#L1178) · [`syncTitle()`](../docs/app.mjs#L1210) · [`overnight()`](../docs/app.mjs#L1225) · [`list(kind, records)`](../docs/app.mjs#L1254) · [`heightAt(time)`](../docs/app.mjs#L1332) · [`queueCenter()`](../docs/app.mjs#L1334) · [`positionNow()`](../docs/app.mjs#L1359) · [`timeline()`](../docs/app.mjs#L1367) · [`setDate(key, time)`](../docs/app.mjs#L1441) · [`render()`](../docs/app.mjs#L1452) · [`backups()`](../docs/app.mjs#L1469) · [`tick()`](../docs/app.mjs#L1507) · [`fit()`](../docs/app.mjs#L1537) · [`reviewActivity()`](../docs/app.mjs#L1564) · [`update()`](../docs/app.mjs#L1602) · [`placeLabel(b)`](../docs/app.mjs#L1628) · [`durationSheet(task)`](../docs/app.mjs#L1632) · [`pendingReview(entry)`](../docs/app.mjs#L1639) · [`questions(entry)`](../docs/app.mjs#L1647) · [`machineHistory(log=false)`](../docs/app.mjs#L1666) · [`enableDrag(btn, b)`](../docs/app.mjs#L1687)
- [blocks.mjs](../docs/blocks.mjs) imports places.mjs, model.mjs
  - [`intersects(block, {start,end})`](../docs/blocks.mjs#L4) · [`conflicts(book, range)`](../docs/blocks.mjs#L8) · [`freeSlot(book, date, minutes, now)`](../docs/blocks.mjs#L13) · [`suggestSlot(book, date, minutes, now, firstDay=0)`](../docs/blocks.mjs#L26) · [`ghostSlot(book, date, minutes, now)`](../docs/blocks.mjs#L37) · [`propose(book, task, now)`](../docs/blocks.mjs#L43) · [`reconsider(book, now)`](../docs/blocks.mjs#L47) · [`placeBlock(book, fields, now, ghost=false)`](../docs/blocks.mjs#L56) · [`needsTodo(fields)`](../docs/blocks.mjs#L75) · [`saveBlock(book, fields, newTask, now)`](../docs/blocks.mjs#L81) · [`connections(book)`](../docs/blocks.mjs#L113) · [`append(map, key, value)`](../docs/blocks.mjs#L119) · [`blocksFor(item)`](../docs/blocks.mjs#L136) · [`itemsFor(entry)`](../docs/blocks.mjs#L137) · [`itemFor(block)`](../docs/blocks.mjs#L138) · [`sourceFor(item)`](../docs/blocks.mjs#L139) · [`durationSourceFor(item)`](../docs/blocks.mjs#L140) · [`nextSuggestion(book, taskId, now)`](../docs/blocks.mjs#L147) · [`acceptSuggestion(book, {taskId,start,end}, now)`](../docs/blocks.mjs#L166)
- [changes.mjs](../docs/changes.mjs) imports lists.mjs
  - [`differences(before, after)`](../docs/changes.mjs#L3) · [`recordEvents(before, after, origin, jobId, wave=0)`](../docs/changes.mjs#L26) · [`drainRecordEvents(before, book, origin, jobId, dispatch, validate)`](../docs/changes.mjs#L45)
- [composer.mjs](../docs/composer.mjs)
  - [`bindSend(writing, button, form)`](../docs/composer.mjs#L3) · [`keepWritingFocus(e)`](../docs/composer.mjs#L4) · [`send(e)`](../docs/composer.mjs#L9) · [`reset()`](../docs/composer.mjs#L38)
- [coordinator.mjs](../docs/coordinator.mjs) imports functions.mjs, protocol-engine.mjs, protocols.mjs, triggers.mjs, changes.mjs, model.mjs, storage.mjs, storage.mjs, answers.mjs, blocks.mjs
  - [`createCoordinator({now,trace,configuration={workflows,events,triggers}}={})`](../docs/coordinator.mjs#L12) · [`executeEvent(book, event, payload, at, trace, jobId, configuration)`](../docs/coordinator.mjs#L16) · [`now()`](../docs/coordinator.mjs#L17) · [`openBook()`](../docs/coordinator.mjs#L34) · [`submit(current, event, payload={})`](../docs/coordinator.mjs#L42)
- [daily.mjs](../docs/daily.mjs) imports model.mjs, tags.mjs, primitives.mjs, answers.mjs
  - [`elapsedDays(a, b)`](../docs/daily.mjs#L7) · [`validDay(value)`](../docs/daily.mjs#L8) · [`upcoming(routine, now)`](../docs/daily.mjs#L10) · [`plannedDates(book, routine, now)`](../docs/daily.mjs#L24) · [`due(book, routine, now)`](../docs/daily.mjs#L32) · [`generate(book, now)`](../docs/daily.mjs#L36) · [`repeatAfter(book, task, now)`](../docs/daily.mjs#L53) · [`storeRoutine(book, input, now)`](../docs/daily.mjs#L59) · [`createDiaryRoutine(book, entryId, draft)`](../docs/daily.mjs#L87) · [`saveRoutine(book, input, now)`](../docs/daily.mjs#L98) · [`installStarter(book, now)`](../docs/daily.mjs#L110)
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
- [interpreter.mjs](../docs/interpreter.mjs) imports knowledge.mjs, phrases.mjs, tokenize.mjs, english.mjs, model.mjs, when.mjs
  - [`upper(s)`](../docs/interpreter.mjs#L13) · [`placeName(s)`](../docs/interpreter.mjs#L14) · [`sentences(tokens, text)`](../docs/interpreter.mjs#L15) · [`flush()`](../docs/interpreter.mjs#L19) · [`takeLeadingTimes(text)`](../docs/interpreter.mjs#L37) · [`splitClauses(sentence, now, knowledge)`](../docs/interpreter.mjs#L49) · [`intent(text)`](../docs/interpreter.mjs#L66) · [`knownPlace(name, knowledge)`](../docs/interpreter.mjs#L93) · [`flexibleClause(text, now, knowledge)`](../docs/interpreter.mjs#L100) · [`inspectClause(raw, now, knowledge)`](../docs/interpreter.mjs#L136) · [`skip(reason)`](../docs/interpreter.mjs#L138) · [`inspectAction(raw, now, {kind,cue,review,personal}, action, leading, corrections, timing, tags)`](../docs/interpreter.mjs#L241) · [`interpret(text, now, source)`](../docs/interpreter.mjs#L295)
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
  - [`empty()`](../docs/model.mjs#L10) · [`pad(n)`](../docs/model.mjs#L11) · [`day(ms = Date.now())`](../docs/model.mjs#L12) · [`clock(ms)`](../docs/model.mjs#L16) · [`shift(date, offset)`](../docs/model.mjs#L20) · [`stamp(date, time)`](../docs/model.mjs#L25) · [`interval(date, start, end)`](../docs/model.mjs#L31) · [`find(book, kind, id)`](../docs/model.mjs#L35) · [`add(book, kind, text, fields = {})`](../docs/model.mjs#L38) · [`links(book, id)`](../docs/model.mjs#L42) · [`linked(book, entryId, part)`](../docs/model.mjs#L49) · [`describeWrite(book, kind, text, entryId, part)`](../docs/model.mjs#L52) · [`write(book, kind, text, entryId = null, part = null)`](../docs/model.mjs#L71) · [`stopSession(s, at)`](../docs/model.mjs#L76) · [`complete(book, id, at)`](../docs/model.mjs#L84) · [`reopen(book, id)`](../docs/model.mjs#L96) · [`rename(book, kind, id, text)`](../docs/model.mjs#L102) · [`remove(book, kind, id, now=Date.now())`](../docs/model.mjs#L120) · [`occupied(block)`](../docs/model.mjs#L151) · [`schedule(book, { id, text, taskId, start, end })`](../docs/model.mjs#L156) · [`validTime(t)`](../docs/model.mjs#L168) · [`validate(book)`](../docs/model.mjs#L169) · [`check(ok)`](../docs/model.mjs#L170) · [`validDate(value)`](../docs/model.mjs#L193) · [`validSession(s)`](../docs/model.mjs#L267)
- [phrases.mjs](../docs/phrases.mjs) imports lexical.mjs, english.mjs
  - [`phrase(text)`](../docs/phrases.mjs#L11) · [`pastAction(text)`](../docs/phrases.mjs#L22) · [`planParts(action)`](../docs/phrases.mjs#L36)
- [places.mjs](../docs/places.mjs) imports activities.mjs, model.mjs
  - [`clean(s)`](../docs/places.mjs#L4) · [`placeFor(task)`](../docs/places.mjs#L6) · [`regularities(book)`](../docs/places.mjs#L14) · [`locatedSlot(book, task, now, search)`](../docs/places.mjs#L36)
- [primitives.mjs](../docs/primitives.mjs)
  - [`now()`](../docs/primitives.mjs#L2) · [`id()`](../docs/primitives.mjs#L3) · [`copy(list)`](../docs/primitives.mjs#L4) · [`add(list, value)`](../docs/primitives.mjs#L7) · [`find(list, key, value)`](../docs/primitives.mjs#L11) · [`update(record, fields)`](../docs/primitives.mjs#L16) · [`remove(list, key, value)`](../docs/primitives.mjs#L19) · [`makeRecord(text, fields, identifier, created)`](../docs/primitives.mjs#L24) · [`record(text, fields = {})`](../docs/primitives.mjs#L29) · [`move(source, destination, key, value)`](../docs/primitives.mjs#L34) · [`del(list, key, value)`](../docs/primitives.mjs#L39)
- [protocol-engine.mjs](../docs/protocol-engine.mjs) imports trigger-engine.mjs
  - [`own(object, key)`](../docs/protocol-engine.mjs#L4) · [`safe(key)`](../docs/protocol-engine.mjs#L5) · [`reference(path, known)`](../docs/protocol-engine.mjs#L6) · [`valueReader(spec, known)`](../docs/protocol-engine.mjs#L12) · [`compileProtocols({workflows,events,triggers,derivedSources=[]}, operations, trace)`](../docs/protocol-engine.mjs#L20) · [`compile(name)`](../docs/protocol-engine.mjs#L22) · [`run(...args)`](../docs/protocol-engine.mjs#L60) · [`executePlans(book, plans)`](../docs/protocol-engine.mjs#L83) · [`run(name, ...args)`](../docs/protocol-engine.mjs#L90) · [`dispatch(event, book, payload={})`](../docs/protocol-engine.mjs#L94) · [`dispatchDerived(book, batch, remaining=256)`](../docs/protocol-engine.mjs#L105)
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
- [storage.mjs](../docs/storage.mjs) imports changes.mjs, changes.mjs, model.mjs
  - [`connect()`](../docs/storage.mjs#L6) · [`transaction(key, run, mode='readwrite')`](../docs/storage.mjs#L19) · [`snapshot(value)`](../docs/storage.mjs#L32) · [`access()`](../docs/storage.mjs#L33) · [`enqueue(current, job)`](../docs/storage.mjs#L42) · [`advance(dispatch)`](../docs/storage.mjs#L56) · [`range(name)`](../docs/storage.mjs#L82) · [`history(name='history')`](../docs/storage.mjs#L83) · [`clearLog()`](../docs/storage.mjs#L90)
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
- [trigger-engine.mjs](../docs/trigger-engine.mjs)
  - [`own(obj, key)`](../docs/trigger-engine.mjs#L2) · [`safe(key)`](../docs/trigger-engine.mjs#L3) · [`plain(obj)`](../docs/trigger-engine.mjs#L4) · [`readReference(path)`](../docs/trigger-engine.mjs#L6) · [`literal(value)`](../docs/trigger-engine.mjs#L11) · [`binding(spec)`](../docs/trigger-engine.mjs#L18) · [`condition(spec)`](../docs/trigger-engine.mjs#L31) · [`allowlist(list, registered, label)`](../docs/trigger-engine.mjs#L59) · [`compileTriggers({sources=[],targets=[],definitions=[]}={}, registeredEvents, registeredWorkflows)`](../docs/trigger-engine.mjs#L67)
- [triggers.mjs](../docs/triggers.mjs)
- [vocabulary.mjs](../docs/vocabulary.mjs)
- [when.mjs](../docs/when.mjs) imports model.mjs, english.mjs
  - [`extractRecurrence(text)`](../docs/when.mjs#L12) · [`dateFor(phrase, now, isPast)`](../docs/when.mjs#L49) · [`minuteCount(value, unit)`](../docs/when.mjs#L77) · [`parseClock(raw)`](../docs/when.mjs#L89) · [`rangeClocks(a, b, warnings)`](../docs/when.mjs#L102) · [`extractWhen(text, now, isPast)`](../docs/when.mjs#L120) · [`uncertain(value)`](../docs/when.mjs#L123) · [`followUpMinutes(raw, now)`](../docs/when.mjs#L219)

## Offline tokenizer

[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.
