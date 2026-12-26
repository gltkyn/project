# Daybook 0.10.1 · Diary to Daily

Scroll up through Diary history and swipe left from a linked entry. Follow its line onto the actual Todo, then swipe left from the Todo to reach its block on the right date. Swipe left again after completion to reach Done. Tap ✧ on a row to highlight its links in place. The linked completed Todos appear below the open list when connections are enabled. Tapping a sky star brings its record into view. On the swipe lines, white points mark entries, violet points mark Todos, blue points mark blocks, and green points mark accomplishments. Dashes indicate a ghost. The **Connection lines** switch hides the connecting strokes.

The Diary sky starts empty. New stars grow and brighten over eight seconds. Existing stars appear steadily on reload. Reduced motion skips the fade. Done records, confirmed sessions and elapsed blocks linked to Done create stars. Notes, open plans and ghosts still have connections on the pages but add no sky decoration. Completing every Todo with the same tag reveals a faint nebula. The sky turns behind the screen once per sidereal day. Reduced motion freezes rotation. The bottom glow gently widens and brightens toward full moon, using a local estimate based on the mean lunar cycle.

**Feather → Space** sets the initial colour immediately. Subsequent choices blend in over three new Done records. Sky preferences and the nightly invitation dismissal stay on this device.

**Review spaces** is available from the feather menu or Space. An in-app invitation appears from 21:00 local time until opened or the day ends. Select a day and an elapsed gap, shorten the times as needed, then write what happened. Saving explicitly logs the text in Diary and Done with a linked block. The Diary timestamp reflects when you wrote. The block reflects when the activity happened.

The space:fill protocol rechecks availability inside the queued transaction. It clips occupied intervals to local day boundaries, ignores movable ghosts, and rejects overlapping or future time. It preserves the original words without requiring interpreter recognition. It does not infer a past Todo. Undo restores the previous book.

## Now

Open a block during its planned time or up to 15 minutes early and tap **Start now**, or write “I started” in Diary. Tap the active strip or block and choose **Finish now**, or write “I finished”. A 09:00–12:00 plan finished at 11:00 immediately leaves 11:00–12:00 available. Review shows the original plan and actual time separately. Confirm to log Done. Completing the linked Todo during a session also stops it and logs Done once. Without a recorded start, Daybook does not infer hours worked.

## Personal words and patterns

Open the feather menu and choose **Words and patterns**. **Try example** fills an empty editor. **Test sentence** previews the current edits without recording anything. **Save knowledge** applies the lists locally. Edit or delete individual lines and save again to change them. A backup includes both lists. Restoring an older backup clears personal knowledge.

In **Words**, give one word or phrase a category on each line.

```text
mosque = place
Grand Mosque = place
praying = activity
oud = instrument
```

In **Patterns**, match a full clause and insert matched words into the result.

```text
I am at {place} => location {place}
I am {activity} => activity {activity}
Add a visit to {place} => todo Visit {place}
Practised {instrument} => done Practise {instrument}
```

Try “Add a visit to Grand Mosque tomorrow for 30 minutes.” Check the date, Todo and tentative time. Open the original entry and choose **Inspect words and actions** to see the match. Location and activity results are observations shown there only. Todo and Done follow normal automatic creation and review. Saving rules alone does not rewrite records. Reopening an entry for inspection or review uses current knowledge.

Personal words can also extend existing plans. An activity can start an action and a place can follow “at”, “in” or “go to”. Invent other categories freely and use them in patterns. Matching ignores case. Use each category once on the left. Use spaces around each placeholder. Each result starts with todo, done, location or activity. Use words, numbers, apostrophes and hyphens. Up to 1,000 word lines and 200 pattern lines, 240 characters per line and 64,000 per list.

Session commands and Diary safeguards for questions, quotations, negatives and conditions take precedence. Explicit personal matches precede built-in intent rules. Overlapping personal matches leave the clause in Diary for inspection.

## Flexible sentence order

“I will study tomorrow from 14:00 to 16:00”, “Tomorrow from 14:00 to 16:00 I will study” and “From 14:00 to 16:00 tomorrow, studying is my plan” yield the same action and interval. Try “At the library tomorrow, I will study for two hours” or “My plan is to study at the library tomorrow for two hours”. A personal rule like “I will rehearse at {place} => todo Practise at {place}” also accepts a known place at the front.

The interpreter keeps verb arguments in order. It moves recognized time, duration and place phrases within a single action and recognizes common plan expressions. Exact personal patterns take priority. Unfamiliar paraphrases, ambiguous modifiers and shared phrases across actions still need review.

## Daybook 0.6.3


Choose **Repeat this Todo** on an open Todo to create a routine using its text, place, tags and duration. The original stays linked to its Diary entry. The first new copy comes after today and any existing scheduled dates for that Todo.

## Tentative time

Open an unscheduled Todo and choose **Suggest time**. If a ghost exists, **Move ghost later** shows the next available time without confirming the block. These options appear when a compatible gap exists. A specified day is respected. Use the time editor for a different day, a fixed start or a trip linked to another activity.

The feather menu shows **Past suggestions** when an open Todo has a ghost that has ended. Open it to mark the Todo done or edit the suggested time. Passing the end time alone never completes a Todo.

## Diary input

Try “Tomorrow from 14:00 to 16:00 I will study.” The day can come before or after the range. For multiple actions, only the first gets the leading time range.

Tap Send or use the keyboard Send key. Shift+Enter inserts a line break. The Send button keeps focus in the Diary editor when tapped while writing.

## Search and review

Open **Search** from the feather menu. Combine words, places and exact single-word tags like `read #books`. Narrow the results by date and record type. Search runs on the current book on this device. Dates use the planned day for dated Todos and Dones, the actual or planned interval for blocks, and the creation date otherwise.

**Pending questions** keeps new Diary actions that need review after the notice fades. Choose individual actions or keep the remaining text in Diary only. If multiple open Todos match a completion, choose the dated copy or log a separate Done. A dismissed action stays available through **Inspect words and actions**. Editing the source text clears obsolete requests.

## Daily and Tags

Write a recurring plan directly in the Diary, for example `I need to work out every 3 days`, `Every three days, I need to work out`, `I will read every day for 30 minutes`, or `I need to clean every Monday`. A clear plan creates a Daily, not an extra standalone Todo. The original words stay in the Diary and the Daily links back to them. The Daily's ordinary generator produces dated Todos within the rolling limits. The default anchor is the entry's local date; an explicit starting date can override it. Uncertain, duplicate or fixed-clock recurring plans require review; unsupported recurrence units and historical habits stay in the Diary.

Swipe to **Daily**, the fifth page, or choose Daily in the feather menu. Add a Daily by selecting weekdays or a calendar interval (every N days) and an anchor date. Each definition projects at most seven upcoming occurrences (today included), no later than fourteen calendar days from today. The Daily generator runs at startup and while the app is idle, replenishing the projection as days pass. It skips ungenerated past dates, retains existing Todos, and never reissues an already projected date. Each occurrence uses its own Todo ID and retains its original occurrence date even if rescheduled. Optional ghost blocks use the existing free-slot search; if no slot fits the Todo remains open. With no duration the ghost uses a 30-minute placeholder. Disable ghost suggestions to leave the time unspecified.

Completing or removing a copy leaves the Daily in place. Editing, pausing or removing the Daily preserves already-issued copies; changes affect only new copies. Open a generated Todo and tap **Edit routine** to change future copies. Backups include the recurrence, anchor and issuance cursor. The optional starter set includes five named prayers, the user's water goal, workout every three days, bathing on workout days, cleaning every two days, and morning/evening toothbrushing. Starter tasks have no assumed time; bathing shares the workout cadence rather than tracking actual workout completion.

Choose **Tags** in the feather menu to open tagged Diary entries, Todos, Dones, routines and blocks. Tags on generated Todos are independent copies.

## Core review

- The feather menu includes **Pending questions**, **Connection lines** and **Machine history**. Unanswered duration questions survive closing the app. **Set duration** is also available on an open Todo. While writing, shared words show possible links. On saved entries the lines follow stored IDs. Tap to highlight or open a linked record.
- Drag a ghost vertically in 15-minute steps to confirm a time. When a ghost is due, the Diary offers a shortcut to the Todo. Only the user can confirm that it happened.
- Location suggestions use the editable [activity dictionary](activities.toml). Run `python3 mobile/activities.py` after editing it. Explicit places override defaults. A majority across at least two confirmed days at the same weekday and local hour counts as usual. Unknown periods are provisional. Confirmed sessions trigger reconsideration of future location ghosts.
- History includes prior text even after edits, deletion, undo and backup restore. It remains in this browser until site data is erased. Backups contain the current book only. Clear the separate execution log in **Machine history**.
- Pinned for later discussion — promises and dates as fixed Timeline points, a separate arrival Todo 15 minutes early, and protection against automatic movement. No appointment inference or arrival buffer is active. Map-based travel estimates remain postponed.


See the [mobile catalogue](CATALOGUE.md) for functions, lists, tags, events and protocols.

Open a Diary entry, Todo, Done or Timeline block and enter comma-separated tags such as `home, reading`. Save to apply. Clear the field to remove all tags. Tags are case-sensitive and belong to that individual record. Existing backups without tags still work.

A small, device-local web app. It starts on Diary. The order is Diary → Todo → Timeline → Done → Daily. Swipe sideways, use the five dots, or press Left and Right outside an editor. Scroll vertically within a page.

## Diary → Todo → Block → Timeline

Write **I need to go to library tomorrow and work there for 4 hours.** Press Enter or tap Send. Diary keeps your words. The Librarian adds **Go to the library** and **Work at the library** to Todo and looks for four free hours tomorrow. With an empty day, Timeline shows a dashed **Ghost** from 09:00 to 13:00. Supply the travel duration separately to suggest a trip immediately before work.

- Tap **Manage todos** in the brief notice to see the list. Tap the calendar beside a Todo to edit its ghost, or swipe twice from Diary to Timeline. The view is already on the new block. Tap the block to open the Todo or its original Diary entry.
- Tap **Confirm time** to keep the slot, adjust the time before confirming, or choose **Remove time** to keep just the Todo. Starting a session also accepts the time.
- **Undo** after an automatic change keeps the Diary entry and restores earlier plans, including any displaced ghosts.
- Swipe up for Diary history. The calendar beside an entry, Todo or Done opens its time. Open the record for all linked blocks.

| Write in Diary | Result |
| --- | --- |
| I need to go home and bath. | Two independent Todos, **Go home** and **Bath**, in writing order. Both link to one Diary entry. |
| I need to go home and then take a bath for 20 minutes. | Only the bath gets a duration. |
| I need to buy milk tomorrow. | A Todo with a tentative half hour tomorrow if available. |
| I will work tomorrow at 14:00. | A Todo with a start. The end stays open. |
| It will take 30 minutes. | After the work entry above, the same Todo gets a 14:00–14:30 block if free. Both Diary entries link to it. |
| I need to make a pie at home for 30 minutes. | A Todo and a ghost in the first free half hour. |
| I’ll read tomorrow from 14:00 to 15:00. | A Todo and a firm interval if available. |
| I need to read in 1h30m for 20 minutes. | Start 90 minutes from now and reserve 20 minutes. |
| I must call Ada. I will walk tomorrow for an hour. | Two Todos linked to separate parts of one entry. Walk gets a ghost if time fits. |
| I bought milk. | Log Done. An exact match to an open Todo asks for confirmation. |
| I might call tomorrow. | Review the proposal. |
| I didn’t call. | Diary only. |

A duration follow-up such as “It will take 30 minutes” or “That takes one hour” applies only to the immediately preceding entry on the same local day. It needs a single open automatic Todo without a stated duration, firm block or manual corrections. A placeholder ghost can be replaced. It respects a stated start and date. Otherwise it can suggest a ghost. For an unresolved duration, choose an open Todo in Pending questions.

### Scheduling

Saving keeps the writing field ready. Uncertain actions stay in Diary with a brief **Review** option. Open **Inspect words and actions** later to revisit them.

When a clear plan lacks both a start and a duration, a ghost suggests 30 minutes on the stated day or searches from tomorrow through the sixth day ahead. Only the ghost uses this estimate. Confirming a time saves it on the Todo.

Ghosts use quarter-hour starts between 09:00 and 21:00. A stated date stays fixed. With a duration and no date the search covers today and the next six local dates. The app checks time availability. It keeps place information on the Todo and does not infer travel or location availability.

Firm plans and recorded sessions are protected. A new firm plan can move overlapping ghosts to other gaps. If no slot fits, the Todo retains its duration without a block. When two firm times conflict, the new Todo keeps its requested start. The notice opens its original time on Timeline. An alternative ghost appears when a gap is available.

### Editing and manual input

- Shift + Enter inserts a new line on a hardware keyboard. The feather defaults to **Interpret Diary**. Choose **Diary only** to bypass interpretation or explicitly add a Todo, Done or time block with the original words. The time block option creates the linked Todo too.
- A clear edit to the source of a single untouched automatic Todo updates the same bullet and its time. Relative dates stay anchored to the original entry. Manual corrections, confirmed times, elapsed plans, sessions, completed work, multiple actions and plans with a separate duration entry stay intact. An ambiguous edit saves the words and keeps the prior plan.
- Tap a Todo's circle to finish it. Completion clears an unaccepted ghost. Firm blocks remain. Reopen with the check in Done.
- Tap a free hour or + on Timeline to make a timed Todo or select an existing Todo. Tap a block to edit its time. An earlier end time means the next day. Old standalone blocks and past Done intervals still open.
- Removing a Diary entry detaches its links and keeps the work. Removing a Todo releases its unrecorded active and future blocks and any ghost. Elapsed firm blocks and sessions survive. Removing a block keeps the Todo.

## Offline interpreter

Open an entry and choose **Inspect words and actions** to review the interpretation. The interpreter checks for separate verb phrases joined by “and”, “then” or “and then” under the same intention. “Buy bread and milk” remains one action. Each independent action has its own time and place. A leading day can apply to all of them. A trailing date that might apply to more than one action needs review. Tentative language, duplicate titles, ambiguous dates, mixed actions and unclear shared clauses stay available for review. Explicitly approved times are firm. A bare “at 5” needs AM or PM. “From 10:30 to 11:30 pm” asks you to verify the inferred start. A deadline such as “by tomorrow” supplies no start. Durations can use words such as “forty-five minutes” or “an hour and twenty five minutes”.

**How it was read** shows the source, matched cues, corrections, timing and individual words. The core rules cover common activities, contractions, places and time expressions. The offline English module also includes 61,934 lowercase dictionary entries. Spelling flags help identify possible past, ongoing, plural and third-person forms. A word can have several meanings, so these are hints. New readings such as “I ought to get some groceries”, “It slipped my mind to call him”, “Spent the entire afternoon wandering around” and “I should probably get around to fixing that” require review. No clock times are inferred from “entire afternoon”.

“I finished it” and “I completed that” can suggest the single open Todo linked to the immediately preceding diary entry on the same local day. Check the title before accepting. Other references remain literal.

The modified SCOWL vocabulary and attribution notices are bundled in [vocabulary.mjs](../docs/vocabulary.mjs). Regenerate with `python3 mobile/build-english.py` on a Debian system with hunspell-en-us installed. Dictionary versions can change the count. Edit phrases in [phrases.mjs](../docs/phrases.mjs) and word forms in [lexical.mjs](../docs/lexical.mjs).

Rules support relative days, weekdays, ISO dates, simple ranges, numbers and durations. Relative dates use the original entry timestamp in the current device time zone. Explicitly quoted entries are left alone. There is no general understanding of English, general pronoun resolution, recurring scheduling or learned behaviour. Rules can miss intent or suggest incorrect actions. Notes over 16,000 UTF-16 units and clauses over 1,200 are saved without interpretation.

## Diary sessions

The mobile Librarian runs on the phone. Use **Interpret Diary** or switch to **Diary only** to bypass it. Each cue is a separate entry. The app uses its submission time, keeps the original words and updates the session in the same local transaction.

| Local time | Diary entry | Result |
| --- | --- | --- |
| Before 17:54 | I will work today from 18:00 to 20:00. | The existing interpreter creates a linked Todo and plan if the slot is free. A manually scheduled block works too. |
| 17:54 | I started | Work starts six minutes early. The planned times stay on the block. |
| 18:30 | a break | The strip switches from green to amber. |
| 18:34 | over | Work resumes. |
| 19:54 | No entry needed | Review shows 1 h 56 min active and 4 min on break. |

- A named start such as **I started working** can match one unique activity within 24 hours. An early start keeps the planned duration and frees the old reservation. A bare **I started** matches one unfinished block in progress or starting within 15 minutes. No match, conflicts or several candidates leave the entry in Diary. Cues match the entire entry without regard to case or trailing periods and exclamation points. **Over** only ends a break. **I finished** ends the session early.
- Tap the strip above the input or the block on Timeline to inspect it. Multiple breaks and overnight blocks work. A break left open lasts through the end. The clock advances the strip without writing repeated entries.
- At the end, **Is this what happened?** opens in the app. If the phone suspends or closes Daybook, review is due on return. Writing or another open editor defers the question. Closing the question leaves **Review** available. No background or push notification is required.
- Confirm the intervals, correct times and location, remove a break, or discard the draft. Confirmation records the actual intervals alongside the original plan and logs Done once, completing a linked Todo. An explicit finish releases unused time immediately. Discard restores the plan only if its time is still free. Editing prior diary entries does not replay the session.
- **Home location** is optional and off by default. While at home, tap the feather → Home location → Set current location as Home. This stores a reference in local device storage outside the backup. With permission, one position check at session start can suggest Home within 150 metres, requiring reported accuracy of 100 metres or better. No continuous tracking. Missing permission or a poor fix leaves location blank. **Forget Home** removes the reference. A recorded place label is part of the session backup.

## iPhone

Serve the contents of the app directory over HTTPS. In Safari use Share → Add to Home Screen, enable Open as Web App when offered, and tap Add. Launch the installed app online once before taking it offline. Check the offline status under the feather → Backup and restore. Test a launch in airplane mode before relying on offline access.

Use the same installed app each time. The installed web app, browser tabs, private browsing and different addresses can have separate storage. Data is held locally in IndexedDB and clearing site data can destroy it. Save a private backup before changing hosts, reinstalling or clearing storage. Restore validates the file and asks before replacing the current records. Files are unencrypted. Anyone with access to the unlocked app can read the records.

Existing installations can get this version by opening online, closing all Daybook tabs and reopening. The feather → Backup and restore shows the version, engine and cache status. Hosting, initial authentication on a private host and updates require connectivity. The app has no diary upload, background interpreter, language-model service or remote dictionary. Keyboard, browser and OS services are outside the app’s control.

## Development

The browser app is independent of the Linux daemon and never imports its library. Rust provides UTF-8 offsets and token types through a small WebAssembly adapter with no host imports. The browser uses a JavaScript fallback if WASM is blocked. The English dictionary and grammar, local calendar rules, proposed actions, model transitions and IndexedDB transactions are separate modules. The page blocks outgoing script connections. The service worker precaches only the local app shell.

Run `node --test mobile/tests/*.mjs` on Node 22+ from the repository root. The bundled engine runs without a build. To regenerate it, add the Rust target with `rustup target add wasm32-unknown-unknown` and run `node mobile/build.mjs`. Serve only the app directory over HTTPS, or use `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs` for local development. Increment the cache key in sw.js with each release. Keep repository files and runtime data out of hosting.

For GitHub Pages, choose Deploy from a branch and select the branch containing these changes with /docs as its source. Only deploy the docs directory. Keep the repository root and runtime data out of web hosting.

## Librarian architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the reusable function hierarchy, protocol definitions and event routes. The Library format is unchanged.

## Review activity

Open the Diary feather menu and select **Review activity**. Pick a local day and one or more JSON files. The browser can supply a Chrome export with a `Browser History` array of URL and time_usec records. For other sources use this layout, with either array optional.

```json
{
  "browser": [{"device":"Laptop","at":"2026-12-21T11:05:00+03:00","url":"https://example.org/"}],
  "apps": [{"device":"Phone","app":"Game","start":"2026-12-21T11:00:00+03:00","end":"2026-12-21T11:30:00+03:00"}]
}
```

Supply foreground sessions only. Use ISO timestamps with offsets or epoch milliseconds. The app reads local files on demand. It does not collect device history automatically. Only hostnames appear for visits. No duration is inferred from visits.

The review compares each observation with overlapping confirmed Timeline sessions excluding breaks. Plans and unconfirmed sessions supply no evidence. Answer **Yes** to count an observation. Someone else, Device left behind and Unsure all exclude it. Overlapping app minutes count once. Closing clears the review. Nothing is written to Diary, Done, backups or habits.

Run `node --test mobile/tests/activity.test.mjs`.

## High priority — Guided import

On a fresh install, bring in old Todos, notes, YouTube Watch Later lists, Pinterest pins and browser bookmarks. Give the user a chance to open a bookmark saved two years ago or make time for a video they meant to watch.

### Teach the importer once per file structure

1. Read a local file. A JSON or TOML parser knows the syntax. The importer still needs to discover where each item begins and what its fields mean.
2. Show a few repeating records side by side. Highlight a field in the original and ask a concrete question such as “Use `folder` as a tag for all 218 bookmarks?” Offer **Yes**, **Choose another meaning** and **Ignore this field**. Let the user mark the repeating group if the importer guessed wrong.
3. Repeat for title or header, tags, timestamp, URL, body and other useful fields. Ask what a timestamp means. A date saved two years ago belongs in the item's history and never becomes a deadline by default.
4. Apply the answers across the file. Preview the resulting items, flag exceptions and possible duplicates, and let the user correct the mapping before confirming the import. Offer to reuse the mapping on later files with the same structure.
5. Keep the original link and source on each imported item. Let the user choose which items to put on the Timeline as editable ghost blocks. For example, suggest a free slot for one Watch Later video using its duration. Opening the block should lead straight to the video. Leave the rest in the list.

### Reusable parts

Any module can call the whole importer or use individual functions. For example, Activity Review could reuse field mapping without creating Todos.

| Function | Input → output |
| --- | --- |
| `read_file` | File → parsed data |
| `find_records` | Parsed data → candidate repeating groups and samples |
| `suggest_mapping` | Samples and destination fields → proposed meanings |
| `ask_mapping` | Proposal and examples → question for the user |
| `apply_answer` | Mapping and user answer → revised mapping |
| `preview_import` | Records, mapping and existing items → proposed items, duplicates and exceptions |

The import protocol tells the Librarian when to ask, wait for a separate answer event and resume. After confirmation, reuse the existing list operations and scheduling protocol. The importer itself never writes to the library or schedules time.

## Postponed ideas

- **Phone and PC working together.** Let Daybook compare activity from both devices in one daily review. Keep the source of each observation visible and ask who used the device when the records conflict. Leave the sync method open.

### Partial work and stated time commitments (0.12.0)

- "I did 60 percent of the cleaning" attaches a cumulative, verbatim progress report to a uniquely matching open Todo. No Done is produced until completion is reported. Ambiguous reports remain in Diary.
- "I finished cleaning" after a linked partial report completes the same Todo. A distinct 100% report also completes it; lower reports are not added as arithmetic.
- "I will study for 4 hours" and "I promise to study for 4 hours" establish a stated duration separately from the scheduled blocks. Confirmed active session time (excluding breaks) fulfills that duration. An early finish frees the remaining interval but keeps the remaining commitment open and proposes another ghost. Ordinary estimated task durations retain the early-completion behavior.
- The Todo list and review sheet distinguish reported percentage, remaining promised time and recorded sessions. No progress is inferred from merely elapsed clock time.
- Scope: exact, unambiguous English matching; unknown or ambiguous progress remains unchanged in Diary. Fixed appointments, richer promise types, explicit renunciation of a promise, and reconciliation of past reports are separate work.

### Unplanned Living Diary sessions (0.12.0)

- A named start without a matching booked interval (e.g. "I just started reading") begins an open-ended activity, not a Todo or an inferred duration.
- Matching present-tense descriptions, explicit breaks/resumes and a finish ("I am reading a book", "I am done") connect to the same block. Only explicit evidence extends the recorded interval; the user can finish from the session sheet as well.
- A finished unplanned activity yields one actual block and Done; the original Diary entries are linked individually. Ghosts can be displaced; conflicting firm intervals remain untouched. A conflict leaves the original words in Diary for later resolution. Unrelated, quoted, negative and future-tense statements do not extend the session.
- This change adopts the session portion of the previously saved Living Diary patch only; the separate composer redesign is not included.

### Trigger and preparation checkpoint (0.13.0)

See [TRIGGERS.md](TRIGGERS.md#active-conditional-protocols-checkpoint-4). The generic
event engine now runs active, configured preparation and conditional suggestion
protocols. Use Todo → Preparation for prerequisites and Feather → Suggestions
for quiet offers. Explicitly tag a workout `after-workout-bathe` (standard tag
editor) or install/migrate the starter workout. This does not infer what a person
did from a title alone, assume a time, or silently delete prior records.
