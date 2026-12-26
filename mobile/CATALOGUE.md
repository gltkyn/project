# Mobile Library

Generated with `node mobile/catalogue.mjs`. Edit the source files and regenerate.

## Lists

All records share id, text, created, tags. Tags are optional. [Tag index](../docs/tags.mjs) groups records by tag across all shelves. [List declarations](../docs/lists.mjs) drive book creation and lookup.

| Module | List | Additional fields | References |
|---|---|---|---|
| Diary | entries | question, reviewParts | blockId → blocks |
| Todo | tasks | routineId, routineDay, status, diaryManaged, trip, waitingSlot, conflict, requiredMinutes, progressReports, prerequisiteIds, part, plannedDay, plannedTime, minutes, location | routineId → routines, entryId → entries, durationEntryId → entries, suggestionId → suggestions |
| Done | dones | part, plannedDay, plannedTime, minutes, location | entryId → entries, reportId → entries, taskId → tasks |
| Daily | routines | weekdays, everyDays, anchorDay, lastDay, paused, minutes, location, suggestTime, presetKey, part | entryId → entries |
| Trigger | suggestions | ruleId, sourceKind, sourceId, sourceText, requiredStatus, state, acceptedTaskId | — |
| Blocks | blocks | start, end, ghost, locationGhost, session | taskId → tasks, doneId → dones |

## Operations

[Function registry](../docs/functions.mjs) and [contracts](contracts.mjs)

| Function | Returns | Effect |
|---|---|---|
| `dependency.add(book, payload, now)` | Todo | Create or link an explicit prerequisite, with cycle checks |
| `dependency.remove(book, payload, now)` | Todo | Unlink preparation and re-evaluate readiness |
| `dependency.reconcile(book, payload, now)` | void | Re-evaluate dependents of a record transition |
| `suggestion.offer(book, payload, now)` | suggestion | Persist one offer per rule and source without booking time |
| `suggestion.answer(book, payload, now)` | suggestion | Accept as Todo or dismiss |
| `daily.workoutBath(book)` | Daily | Opt in starter workout and pause legacy bathing recurrence |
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
| `todo.complete(book, id, now)` | Done | Closes a Todo (only if any promised duration is fulfilled) and inserts Done |
| `todo.reopen(book, id)` | void | Reopens Todo and removes Done |
| `blocks.nextSuggestion(book, taskId, now)` | slot or null | Preview a compatible free gap without reserving it |
| `blocks.acceptSuggestion(book, payload, now)` | ghost block | Recheck availability and move or create a tentative block |
| `blocks.connections(book)` | snapshot lookup functions | Resolves sources, bullets and chronological blocks by ID |
| `blocks.needsTodo(block)` | boolean | Checks if a new block needs a Todo |
| `blocks.save(book, block, newTask, now)` | block | Adds or edits linked time and relocates displaced ghosts |
| `blocks.freeSlot(book, date, minutes, now)` | interval or null | Searches fixed day or seven dates |
| `session.cue(text, book, at)` | cue or undefined | Matches a session phrase against the active context |
| `session.control(book, id, command, now)` | block | Starts or finishes the selected session without a Diary entry |
| `session.observe(book, entry)` | block or undefined | Links successful Diary cues to the session block and updates session or breaks |
| `session.review(book, id, now, answer)` | void | Discards or confirms work; retains unfinished commitments |
| `session.location(book, id, start, place)` | void | Updates matching active session |

## Events and protocols

[Ordered steps and argument bindings](../docs/protocols.mjs). A question mark marks a conditional step.

| Event | Workflow | Ordered calls | Result |
|---|---|---|---|
| dependency:add | dependency.add | clock.now → dependency.add | prep |
| dependency:remove | dependency.remove | clock.now → dependency.remove | task |
| nested | dependency.reconcile | clock.now → dependency.reconcile | void |
| nested | suggestion.offer | clock.now → suggestion.offer | suggestion |
| suggestion:answer | suggestion.answer | clock.now → suggestion.answer | suggestion |
| daily:workoutBath | daily.workoutBath | daily.workoutBath | routine |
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

- [actions.mjs](../docs/actions.mjs) imports readiness.mjs, progress.mjs, daily.mjs, answers.mjs, blocks.mjs, blocks.mjs, model.mjs, primitives.mjs, when.mjs, interpreter.mjs, protocol-engine.mjs, protocols.mjs
  - [`key(text)`](../docs/actions.mjs#L14) · [`durationAction(book, previous, raw, created, entryId)`](../docs/actions.mjs#L17) · [`withoutPlaceholder(book, taskId)`](../docs/actions.mjs#L38) · [`prepare(book, raw, created, entryId=null, now=created)`](../docs/actions.mjs#L43) · [`automaticDrafts(analysis, now)`](../docs/actions.mjs#L132) · [`checkDraft(book, entryId, draft)`](../docs/actions.mjs#L137) · [`draftItem(book, entryId, draft)`](../docs/actions.mjs#L141) · [`draftDetails(item, draft)`](../docs/actions.mjs#L186) · [`draftSchedule(book, item, {kind,ghost,now,locationGhost}, range, id)`](../docs/actions.mjs#L204) · [`applyDraft(book, entryId, draft)`](../docs/actions.mjs#L219) · [`positionGhost(book, draft)`](../docs/actions.mjs#L223) · [`captureDrafts(book, entryId, drafts)`](../docs/actions.mjs#L232) · [`priority(d)`](../docs/actions.mjs#L235) · [`revise(book, kind, id, text, now)`](../docs/actions.mjs#L258)
- [activities.mjs](../docs/activities.mjs)
- [activity.mjs](../docs/activity.mjs) imports librarian.mjs
  - [`instant(value)`](../docs/activity.mjs#L4) · [`observations(data, from, until)`](../docs/activity.mjs#L10) · [`add(device, label, start, end=null)`](../docs/activity.mjs#L16) · [`assess(rows, blocks)`](../docs/activity.mjs#L33) · [`summary(rows)`](../docs/activity.mjs#L40)
- [answers.mjs](../docs/answers.mjs) imports readiness.mjs, model.mjs, blocks.mjs, when.mjs
  - [`waiting(book)`](../docs/answers.mjs#L6) · [`clarification(text, now)`](../docs/answers.mjs#L10) · [`matches(text, task)`](../docs/answers.mjs#L16) · [`words(s)`](../docs/answers.mjs#L17) · [`suggest(book, t, now)`](../docs/answers.mjs#L22) · [`answer(book, {id,entryId,minutes}, now)`](../docs/answers.mjs#L41)
- [app.mjs](../docs/app.mjs) imports readiness.mjs, suggestions.mjs, progress.mjs, threads.mjs, sky.mjs, spaces.mjs, knowledge.mjs, composer.mjs, daily.mjs, answers.mjs, coordinator.mjs, activity.mjs, tag-field.mjs, librarian.mjs, home.mjs, coordinator.mjs, tokenize.mjs, model.mjs, icons.mjs
  - [`$(s)`](../docs/app.mjs#L21) · [`countLabel(n, label, plural=label+'s')`](../docs/app.mjs#L28) · [`live()`](../docs/app.mjs#L32) · [`node(tag, cls, text)`](../docs/app.mjs#L33) · [`action(label, glyph, fn, cls)`](../docs/app.mjs#L39) · [`niceDate(key)`](../docs/app.mjs#L49) · [`relative(key)`](../docs/app.mjs#L52) · [`toast(text, label, fn, ms=5000)`](../docs/app.mjs#L58) · [`report(e)`](../docs/app.mjs#L70) · [`change(event, payload, message, after, keepDiary=false)`](../docs/app.mjs#L83) · [`sections()`](../docs/app.mjs#L116) · [`go(target, instant=false)`](../docs/app.mjs#L128) · [`diaryScroll(history)`](../docs/app.mjs#L141) · [`release(e)`](../docs/app.mjs#L173) · [`blockLabel(block)`](../docs/app.mjs#L202) · [`revealBlock(block)`](../docs/app.mjs#L206) · [`jumpBlock(block)`](../docs/app.mjs#L212) · [`captureMessage({auto,items})`](../docs/app.mjs#L219) · [`quietNotice()`](../docs/app.mjs#L235) · [`saveDiary(raw)`](../docs/app.mjs#L240) · [`preview(entry)`](../docs/app.mjs#L298) · [`inspect(entry)`](../docs/app.mjs#L301) · [`evidence(entry, analysis, draft, expanded)`](../docs/app.mjs#L308) · [`toggle(label, checked)`](../docs/app.mjs#L334) · [`durationText(n)`](../docs/app.mjs#L343) · [`review(entry, analysis, index=0, inspecting=false)`](../docs/app.mjs#L344) · [`selectedTodo()`](../docs/app.mjs#L392) · [`keep()`](../docs/app.mjs#L416) · [`update()`](../docs/app.mjs#L425) · [`paintSession(el, s, from, to, now, vertical=false)`](../docs/app.mjs#L482) · [`elapsed(ms)`](../docs/app.mjs#L492) · [`sessionLabel(s)`](../docs/app.mjs#L493) · [`sessionButton(b, now)`](../docs/app.mjs#L497) · [`refreshSessions(prompt=true)`](../docs/app.mjs#L511) · [`sessionSheet(b)`](../docs/app.mjs#L527) · [`answerSession(b, answer)`](../docs/app.mjs#L562) · [`editSession(b)`](../docs/app.mjs#L565) · [`local(label, t)`](../docs/app.mjs#L568) · [`read()`](../docs/app.mjs#L571) · [`homeSettings()`](../docs/app.mjs#L590) · [`locateSession(block)`](../docs/app.mjs#L609) · [`setMode(kind)`](../docs/app.mjs#L623) · [`resizeWriting()`](../docs/app.mjs#L633) · [`clearWriting()`](../docs/app.mjs#L637) · [`palette()`](../docs/app.mjs#L663) · [`nightly()`](../docs/app.mjs#L680) · [`reviewSpaces(key=day())`](../docs/app.mjs#L686) · [`strandsFor(container, text, tasks)`](../docs/app.mjs#L718) · [`highlight()`](../docs/app.mjs#L729) · [`previewLinks()`](../docs/app.mjs#L735) · [`show(title)`](../docs/app.mjs#L760) · [`knowledgeEditor()`](../docs/app.mjs#L775) · [`data()`](../docs/app.mjs#L788) · [`test()`](../docs/app.mjs#L789) · [`update()`](../docs/app.mjs#L817) · [`menu(container=null)`](../docs/app.mjs#L826) · [`dailyLabel(r)`](../docs/app.mjs#L881) · [`routines()`](../docs/app.mjs#L885) · [`starterSheet()`](../docs/app.mjs#L919) · [`reviewDaily(entry, analysis, index, inspecting)`](../docs/app.mjs#L928) · [`routineEditor(r, source, reviewing)`](../docs/app.mjs#L933) · [`recurrenceFields()`](../docs/app.mjs#L954) · [`payload()`](../docs/app.mjs#L976) · [`recordLink(link, kind, id, date)`](../docs/app.mjs#L1007) · [`searchSheet()`](../docs/app.mjs#L1019) · [`update()`](../docs/app.mjs#L1037) · [`more()`](../docs/app.mjs#L1042) · [`browseTags()`](../docs/app.mjs#L1061) · [`runDaily()`](../docs/app.mjs#L1074) · [`field(label, type, value='')`](../docs/app.mjs#L1079) · [`submit(label, fn, del, removeLabel='Remove')`](../docs/app.mjs#L1093) · [`actionLinks(item, showItem=true)`](../docs/app.mjs#L1105) · [`sourceLink(item)`](../docs/app.mjs#L1116) · [`blockSources(block)`](../docs/app.mjs#L1122) · [`suggestTime(taskId, existing)`](../docs/app.mjs#L1132) · [`suggestionsSheet()`](../docs/app.mjs#L1146) · [`suggestionSheet(record)`](../docs/app.mjs#L1153) · [`preparationSheet(task)`](../docs/app.mjs#L1165) · [`edit(kind, record)`](../docs/app.mjs#L1183) · [`saved(result)`](../docs/app.mjs#L1244) · [`save()`](../docs/app.mjs#L1246) · [`remove()`](../docs/app.mjs#L1250) · [`editBlock(record=null, taskId=null, hour=null, draft=null, taskTags)`](../docs/app.mjs#L1257) · [`syncTitle()`](../docs/app.mjs#L1289) · [`overnight()`](../docs/app.mjs#L1304) · [`list(kind, records)`](../docs/app.mjs#L1333) · [`heightAt(time)`](../docs/app.mjs#L1423) · [`queueCenter()`](../docs/app.mjs#L1425) · [`positionNow()`](../docs/app.mjs#L1450) · [`timeline()`](../docs/app.mjs#L1458) · [`setDate(key, time)`](../docs/app.mjs#L1532) · [`render()`](../docs/app.mjs#L1543) · [`backups()`](../docs/app.mjs#L1560) · [`tick()`](../docs/app.mjs#L1598) · [`fit()`](../docs/app.mjs#L1628) · [`reviewActivity()`](../docs/app.mjs#L1655) · [`update()`](../docs/app.mjs#L1693) · [`placeLabel(b)`](../docs/app.mjs#L1719) · [`durationSheet(task)`](../docs/app.mjs#L1723) · [`pendingReview(entry)`](../docs/app.mjs#L1730) · [`questions(entry)`](../docs/app.mjs#L1738) · [`machineHistory(log=false)`](../docs/app.mjs#L1757) · [`enableDrag(btn, b)`](../docs/app.mjs#L1778)
- [blocks.mjs](../docs/blocks.mjs) imports readiness.mjs, places.mjs, model.mjs
  - [`intersects(block, {start,end})`](../docs/blocks.mjs#L5) · [`conflicts(book, range)`](../docs/blocks.mjs#L9) · [`freeSlot(book, date, minutes, now)`](../docs/blocks.mjs#L14) · [`suggestSlot(book, date, minutes, now, firstDay=0)`](../docs/blocks.mjs#L27) · [`ghostSlot(book, date, minutes, now)`](../docs/blocks.mjs#L38) · [`propose(book, task, now)`](../docs/blocks.mjs#L44) · [`reconsider(book, now)`](../docs/blocks.mjs#L49) · [`placeBlock(book, fields, now, ghost=false)`](../docs/blocks.mjs#L58) · [`needsTodo(fields)`](../docs/blocks.mjs#L77) · [`saveBlock(book, fields, newTask, now)`](../docs/blocks.mjs#L83) · [`connections(book)`](../docs/blocks.mjs#L115) · [`append(map, key, value)`](../docs/blocks.mjs#L121) · [`blocksFor(item)`](../docs/blocks.mjs#L139) · [`itemsFor(entry)`](../docs/blocks.mjs#L140) · [`itemFor(block)`](../docs/blocks.mjs#L141) · [`sourceFor(item)`](../docs/blocks.mjs#L142) · [`durationSourceFor(item)`](../docs/blocks.mjs#L143) · [`nextSuggestion(book, taskId, now)`](../docs/blocks.mjs#L150) · [`acceptSuggestion(book, {taskId,start,end}, now)`](../docs/blocks.mjs#L169)
- [changes.mjs](../docs/changes.mjs) imports lists.mjs
  - [`differences(before, after)`](../docs/changes.mjs#L3) · [`recordEvents(before, after, origin, jobId, wave=0)`](../docs/changes.mjs#L26) · [`drainRecordEvents(before, book, origin, jobId, dispatch, validate)`](../docs/changes.mjs#L45)
- [composer.mjs](../docs/composer.mjs)
  - [`bindSend(writing, button, form)`](../docs/composer.mjs#L3) · [`keepWritingFocus(e)`](../docs/composer.mjs#L4) · [`send(e)`](../docs/composer.mjs#L9) · [`reset()`](../docs/composer.mjs#L38)
- [coordinator.mjs](../docs/coordinator.mjs) imports functions.mjs, protocol-engine.mjs, protocols.mjs, triggers.mjs, changes.mjs, model.mjs, storage.mjs, storage.mjs, answers.mjs, blocks.mjs
  - [`createCoordinator({now,trace,configuration={workflows,events,triggers}}={})`](../docs/coordinator.mjs#L12) · [`executeEvent(book, event, payload, at, trace, jobId, configuration)`](../docs/coordinator.mjs#L16) · [`now()`](../docs/coordinator.mjs#L17) · [`openBook()`](../docs/coordinator.mjs#L34) · [`submit(current, event, payload={})`](../docs/coordinator.mjs#L42)
- [daily.mjs](../docs/daily.mjs) imports suggestions.mjs, model.mjs, tags.mjs, primitives.mjs, answers.mjs
  - [`elapsedDays(a, b)`](../docs/daily.mjs#L8) · [`validDay(value)`](../docs/daily.mjs#L9) · [`upcoming(routine, now)`](../docs/daily.mjs#L11) · [`plannedDates(book, routine, now)`](../docs/daily.mjs#L25) · [`due(book, routine, now)`](../docs/daily.mjs#L33) · [`generate(book, now)`](../docs/daily.mjs#L37) · [`repeatAfter(book, task, now)`](../docs/daily.mjs#L54) · [`storeRoutine(book, input, now)`](../docs/daily.mjs#L60) · [`createDiaryRoutine(book, entryId, draft)`](../docs/daily.mjs#L88) · [`saveRoutine(book, input, now)`](../docs/daily.mjs#L99) · [`installStarter(book, now)`](../docs/daily.mjs#L111)
- [dependencies.mjs](../docs/dependencies.mjs) imports model.mjs, answers.mjs, readiness.mjs
  - [`reconcileTask(book, task, now)`](../docs/dependencies.mjs#L7) · [`addPreparation(book, {taskId,prerequisiteId,text}, now)`](../docs/dependencies.mjs#L19) · [`removePreparation(book, {taskId,prerequisiteId}, now)`](../docs/dependencies.mjs#L41) · [`reconcilePreparation(book, {sourceId}, now)`](../docs/dependencies.mjs#L52)
- [engine.mjs](../docs/engine.mjs)
- [english.mjs](../docs/english.mjs) imports lexical.mjs
  - [`add(tag, words)`](../docs/english.mjs#L4) · [`verb(base, past, progressive, participle)`](../docs/english.mjs#L26) · [`lookupVerb(word)`](../docs/english.mjs#L57) · [`tagTokens(tokens)`](../docs/english.mjs#L58)
- [functions.mjs](../docs/functions.mjs) imports dependencies.mjs, suggestions.mjs, spaces.mjs, knowledge.mjs, search.mjs, reviews.mjs, daily.mjs, answers.mjs, primitives.mjs, model.mjs, librarian.mjs, record-types.mjs, blocks.mjs, actions.mjs, lists.mjs, tags.mjs
  - [`op(arity, run)`](../docs/functions.mjs#L18) · [`analyze(book, text, created)`](../docs/functions.mjs#L19) · [`restore(book, data, preserveEntry)`](../docs/functions.mjs#L22) · [`location(book, id, start, place)`](../docs/functions.mjs#L27) · [`functions(now=primitives.now)`](../docs/functions.mjs#L31)
- [home.mjs](../docs/home.mjs)
  - [`hasHome()`](../docs/home.mjs#L3) · [`forgetHome()`](../docs/home.mjs#L6) · [`locate()`](../docs/home.mjs#L9) · [`fail()`](../docs/home.mjs#L11) · [`rememberHome()`](../docs/home.mjs#L20) · [`atHome()`](../docs/home.mjs#L23)
- [icons.mjs](../docs/icons.mjs)
  - [`icon(key)`](../docs/icons.mjs#L18)
- [index.html](../docs/index.html)
- [interpreter.mjs](../docs/interpreter.mjs) imports progress.mjs, knowledge.mjs, phrases.mjs, tokenize.mjs, english.mjs, model.mjs, when.mjs
  - [`upper(s)`](../docs/interpreter.mjs#L14) · [`placeName(s)`](../docs/interpreter.mjs#L15) · [`sentences(tokens, text)`](../docs/interpreter.mjs#L16) · [`flush()`](../docs/interpreter.mjs#L20) · [`takeLeadingTimes(text)`](../docs/interpreter.mjs#L38) · [`splitClauses(sentence, now, knowledge)`](../docs/interpreter.mjs#L50) · [`intent(text)`](../docs/interpreter.mjs#L67) · [`knownPlace(name, knowledge)`](../docs/interpreter.mjs#L94) · [`flexibleClause(text, now, knowledge)`](../docs/interpreter.mjs#L101) · [`inspectClause(raw, now, knowledge)`](../docs/interpreter.mjs#L137) · [`skip(reason)`](../docs/interpreter.mjs#L139) · [`inspectAction(raw, now, {kind,cue,review,personal}, action, leading, corrections, timing, tags)`](../docs/interpreter.mjs#L243) · [`interpret(text, now, source)`](../docs/interpreter.mjs#L298)
- [knowledge.mjs](../docs/knowledge.mjs)
  - [`clean(s)`](../docs/knowledge.mjs#L2) · [`key(s)`](../docs/knowledge.mjs#L3) · [`lines(text, label, limit, read)`](../docs/knowledge.mjs#L6) · [`fail(why)`](../docs/knowledge.mjs#L11) · [`compileKnowledge({words,patterns})`](../docs/knowledge.mjs#L16) · [`saveKnowledge(book, {words,patterns})`](../docs/knowledge.mjs#L52) · [`personalMatch({tags,rules,maxWords}, text)`](../docs/knowledge.mjs#L59)
- [lexical.mjs](../docs/lexical.mjs) imports vocabulary.mjs
  - [`reading(word)`](../docs/lexical.mjs#L29)
- [librarian.mjs](../docs/librarian.mjs) imports readiness.mjs, blocks.mjs, progress.mjs, answers.mjs, model.mjs
  - [`activityName(text)`](../docs/librarian.mjs#L9) · [`clean(text)`](../docs/librarian.mjs#L17) · [`namedStart(text)`](../docs/librarian.mjs#L18) · [`whileName(text)`](../docs/librarian.mjs#L19) · [`sameActivity(a, b)`](../docs/librarian.mjs#L20) · [`cue(text, book, at)`](../docs/librarian.mjs#L26) · [`pending(book, now)`](../docs/librarian.mjs#L41) · [`running(book, now)`](../docs/librarian.mjs#L46) · [`observe(book, entry, selectedId=null)`](../docs/librarian.mjs#L53) · [`overlaps(b)`](../docs/librarian.mjs#L92) · [`controlSession(book, id, command, at)`](../docs/librarian.mjs#L131) · [`segments(s, until=s.end)`](../docs/librarian.mjs#L141) · [`add(to, rest)`](../docs/librarian.mjs#L144) · [`reviewSession(book, id, now, answer)`](../docs/librarian.mjs#L157)
- [lists.mjs](../docs/lists.mjs)
  - [`newLists()`](../docs/lists.mjs#L15) · [`shelf(book, name)`](../docs/lists.mjs#L16)
- [manifest.webmanifest](../docs/manifest.webmanifest)
- [mark.svg](../docs/mark.svg)
- [model.mjs](../docs/model.mjs) imports readiness.mjs, progress.mjs, knowledge.mjs, lists.mjs, tags.mjs, primitives.mjs, record-types.mjs, protocol-engine.mjs, protocols.mjs
  - [`empty()`](../docs/model.mjs#L12) · [`pad(n)`](../docs/model.mjs#L13) · [`day(ms = Date.now())`](../docs/model.mjs#L14) · [`clock(ms)`](../docs/model.mjs#L18) · [`shift(date, offset)`](../docs/model.mjs#L22) · [`stamp(date, time)`](../docs/model.mjs#L27) · [`interval(date, start, end)`](../docs/model.mjs#L33) · [`find(book, kind, id)`](../docs/model.mjs#L37) · [`add(book, kind, text, fields = {})`](../docs/model.mjs#L40) · [`links(book, id)`](../docs/model.mjs#L44) · [`linked(book, entryId, part)`](../docs/model.mjs#L51) · [`describeWrite(book, kind, text, entryId, part)`](../docs/model.mjs#L54) · [`write(book, kind, text, entryId = null, part = null)`](../docs/model.mjs#L73) · [`stopSession(s, at)`](../docs/model.mjs#L78) · [`complete(book, id, at)`](../docs/model.mjs#L86) · [`reopen(book, id)`](../docs/model.mjs#L100) · [`rename(book, kind, id, text)`](../docs/model.mjs#L106) · [`remove(book, kind, id, now=Date.now())`](../docs/model.mjs#L124) · [`occupied(block)`](../docs/model.mjs#L158) · [`schedule(book, { id, text, taskId, start, end })`](../docs/model.mjs#L163) · [`validTime(t)`](../docs/model.mjs#L175) · [`validate(book)`](../docs/model.mjs#L176) · [`check(ok)`](../docs/model.mjs#L177) · [`validDate(value)`](../docs/model.mjs#L201) · [`validSession(s)`](../docs/model.mjs#L299)
- [phrases.mjs](../docs/phrases.mjs) imports lexical.mjs, english.mjs
  - [`phrase(text)`](../docs/phrases.mjs#L11) · [`pastAction(text)`](../docs/phrases.mjs#L22) · [`planParts(action)`](../docs/phrases.mjs#L36)
- [places.mjs](../docs/places.mjs) imports activities.mjs, model.mjs
  - [`clean(s)`](../docs/places.mjs#L4) · [`placeFor(task)`](../docs/places.mjs#L6) · [`regularities(book)`](../docs/places.mjs#L14) · [`locatedSlot(book, task, now, search)`](../docs/places.mjs#L36)
- [primitives.mjs](../docs/primitives.mjs)
  - [`now()`](../docs/primitives.mjs#L2) · [`id()`](../docs/primitives.mjs#L3) · [`copy(list)`](../docs/primitives.mjs#L4) · [`add(list, value)`](../docs/primitives.mjs#L7) · [`find(list, key, value)`](../docs/primitives.mjs#L11) · [`update(record, fields)`](../docs/primitives.mjs#L16) · [`remove(list, key, value)`](../docs/primitives.mjs#L19) · [`makeRecord(text, fields, identifier, created)`](../docs/primitives.mjs#L24) · [`record(text, fields = {})`](../docs/primitives.mjs#L29) · [`move(source, destination, key, value)`](../docs/primitives.mjs#L34) · [`del(list, key, value)`](../docs/primitives.mjs#L39)
- [progress.mjs](../docs/progress.mjs) imports english.mjs
  - [`activityKey(text)`](../docs/progress.mjs#L4) · [`percentReport(text)`](../docs/progress.mjs#L9) · [`progressLike(text)`](../docs/progress.mjs#L16) · [`workedMs(book, taskId)`](../docs/progress.mjs#L19) · [`remainingMinutes(book, task)`](../docs/progress.mjs#L23)
- [protocol-engine.mjs](../docs/protocol-engine.mjs) imports trigger-engine.mjs
  - [`own(object, key)`](../docs/protocol-engine.mjs#L4) · [`safe(key)`](../docs/protocol-engine.mjs#L5) · [`reference(path, known)`](../docs/protocol-engine.mjs#L6) · [`valueReader(spec, known)`](../docs/protocol-engine.mjs#L12) · [`compileProtocols({workflows,events,triggers,derivedSources=[]}, operations, trace)`](../docs/protocol-engine.mjs#L20) · [`compile(name)`](../docs/protocol-engine.mjs#L22) · [`run(...args)`](../docs/protocol-engine.mjs#L60) · [`executePlans(book, plans)`](../docs/protocol-engine.mjs#L83) · [`run(name, ...args)`](../docs/protocol-engine.mjs#L90) · [`dispatch(event, book, payload={})`](../docs/protocol-engine.mjs#L94) · [`dispatchDerived(book, batch, remaining=256)`](../docs/protocol-engine.mjs#L105)
- [protocols.mjs](../docs/protocols.mjs)
  - [`ref(path)`](../docs/protocols.mjs#L4) · [`step(op, args, as, condition={})`](../docs/protocols.mjs#L5) · [`call(name, args, as, condition={})`](../docs/protocols.mjs#L6) · [`event(steps, result)`](../docs/protocols.mjs#L7) · [`p(key)`](../docs/protocols.mjs#L8)
- [readiness.mjs](../docs/readiness.mjs)
  - [`unfinishedPrerequisites(book, task)`](../docs/readiness.mjs#L2) · [`ready(book, task)`](../docs/readiness.mjs#L5) · [`reaches(book, from, target)`](../docs/readiness.mjs#L8)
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
  - [`connect()`](../docs/storage.mjs#L6) · [`transaction(key, run, mode='readwrite')`](../docs/storage.mjs#L19) · [`snapshot(value)`](../docs/storage.mjs#L32) · [`access()`](../docs/storage.mjs#L33) · [`enqueue(current, job)`](../docs/storage.mjs#L42) · [`advance(dispatch)`](../docs/storage.mjs#L56) · [`range(name)`](../docs/storage.mjs#L84) · [`history(name='history')`](../docs/storage.mjs#L85) · [`clearLog()`](../docs/storage.mjs#L92)
- [style.css](../docs/style.css)
- [suggestions.mjs](../docs/suggestions.mjs) imports model.mjs, lists.mjs, primitives.mjs, tags.mjs
  - [`available(book, suggestion)`](../docs/suggestions.mjs#L9) · [`pendingSuggestions(book)`](../docs/suggestions.mjs#L14) · [`offer(book, {ruleId,sourceKind,sourceId,text,requiredStatus}, now)`](../docs/suggestions.mjs#L17) · [`answerSuggestion(book, {id:identifier,accept}, now)`](../docs/suggestions.mjs#L27) · [`enableWorkoutBath(book)`](../docs/suggestions.mjs#L42)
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
- [triggers.mjs](../docs/triggers.mjs) imports suggestions.mjs
- [vocabulary.mjs](../docs/vocabulary.mjs)
- [when.mjs](../docs/when.mjs) imports model.mjs, english.mjs
  - [`extractRecurrence(text)`](../docs/when.mjs#L12) · [`dateFor(phrase, now, isPast)`](../docs/when.mjs#L49) · [`minuteCount(value, unit)`](../docs/when.mjs#L77) · [`parseClock(raw)`](../docs/when.mjs#L89) · [`rangeClocks(a, b, warnings)`](../docs/when.mjs#L102) · [`extractWhen(text, now, isPast)`](../docs/when.mjs#L120) · [`uncertain(value)`](../docs/when.mjs#L123) · [`followUpMinutes(raw, now)`](../docs/when.mjs#L219)

## Offline tokenizer

[Rust bridge](wasm.rs) exposes input, scan and output. [Tokenizer](../src/tokenizer.rs) supplies tokenize and Token.span. [Build script](build.mjs) packages the WebAssembly module. [Dictionary builder](build-english.py) prepares English vocabulary.
