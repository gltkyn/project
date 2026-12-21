# Daybook 0.3

See the [mobile catalogue](CATALOGUE.md) for functions, lists, tags, events and protocols.

Open a Diary entry, Todo, Done or Timeline block and enter comma-separated tags such as `home, reading`. Save to apply. Clear the field to remove all tags. Tags are case-sensitive and belong to that individual record. Existing backups without tags still work.

A small, device-local web app. It starts on Diary, between Timeline and Done. Todo follows Done. Swipe sideways, use the four dots, or press Left and Right outside an editor. Scroll vertically within a page.

## Use

- Submit plain text to save a timestamped entry. Shift + Enter inserts a new line on a hardware keyboard. Swipe up for history. Tap an entry to edit it or make a linked Todo or Done.
- Tap the feather before submitting to also create a Todo, Done or time block. Diary keeps the original text. A manually created block is independent unless linked to a Todo.
- Tap a Todo's calendar to schedule it. Tap its circle to finish. The Done record gets the completion timestamp and keeps the link to the Todo. Reopen with the check in Done. Scheduled intervals are kept as planned, even when completion was early or late.
- Tap a free hour or + on Timeline to create a block. Tap the block to edit. An earlier end time means the next day. Times use device local time. Blocks cannot overlap. Now jumps to the current day and time.
- Removing a Diary entry or an open Todo keeps its dependent records and clears their links. Undo is available immediately after edits and removals. Keep backups for long term recovery.

## Offline interpreter

The feather defaults to **Interpret Diary**. The app runs the rules once on submit. To bypass them for one entry, select **Diary only** before writing. To inspect an entry later, open Diary history, tap the entry and choose **Inspect words and actions**. Save edits before inspecting. Editing a source leaves its linked records alone.

- “I need to read for an hour and a half.” previews the first free 90 minutes between 09:00 and 21:00 over seven local dates starting today. Turn off Timeline to keep just the duration. A date you supply stays fixed. The Todo calendar also checks for a gap when you schedule an undated Todo with a duration. Suggestions check time availability only.
- “I need to read in 1h30m for 20 minutes.” starts 90 minutes from the entry and lasts 20 minutes.
- “I need to buy milk tomorrow.” adds a linked Todo with a date.
- “I’ll read tomorrow from 14:00 to 15:00.” adds the Todo and its block if the time is free. Undo keeps the Diary entry.
- “I need to go to school tomorrow and read there for three hours.” offers **Read at school** and a suggested free interval. Suggestions use quarter-hour starts between 09:00 and 21:00. Change the time, uncheck Timeline, keep only the Diary entry, or tap **Add both**. A proposal never reserves time before confirmation.
- “I bought milk.” logs Done. An exact match to an open Todo needs confirmation before completing it. Completed work with a clear past interval can also get a block.
- “I might call tomorrow.” opens review. “I didn’t call.” stays in Diary. Most unrecognised sentences also stay in Diary.
- “In two weeks, I need to read.” and “I finished reading three days ago.” use calendar dates relative to the entry. A deadline like “by tomorrow” goes to review.
- If your requested interval is occupied, review offers a later free daytime interval on the same date when one fits. Tap the suggested time to preview it, then **Add both** to book. Leaving Timeline off keeps the requested time on the Todo.
- “I will read tomorrow from 10:30 to 11:30 pm.” previews 22:30–23:30 for review. Write both AM/PM markers or use two 24-hour times to be explicit. “At 9 in the morning” also asks for confirmation. A period such as “in the evening” alone supplies no hour.
- Durations accept numbers such as “forty-five minutes” and “an hour and twenty five minutes”.
- Multiple supported actions can be approved independently. A new overlapping block is always rejected. A missing end or ambiguous time needs review. A bare “at 5” has no AM/PM. With a colon the clock uses 24-hour time unless AM or PM is present.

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
| 20:00 | No entry needed | Review shows 2 h 2 min active and 4 min on break. |

- Start matches one unfinished block in progress or starting within 15 minutes. No match, conflicts or several candidates leave the entry in Diary. Cues match the entire entry without regard to case or trailing periods and exclamation points. **Over** only ends a break. **I finished** ends the session early.
- Tap the strip above the input or the block on Timeline to inspect it. Multiple breaks and overnight blocks work. A break left open lasts through the end. The clock advances the strip without writing repeated entries.
- At the end, **Is this what happened?** opens in the app. If the phone suspends or closes Daybook, review is due on return. Writing or another open editor defers the question. Closing the question leaves **Review** available. No background or push notification is required.
- Confirm the intervals, correct times and location, remove a break, or discard the draft. Confirmation records the actual intervals alongside the original plan and logs Done once, completing a linked Todo. Discarding keeps the diary and plan. An early finish releases the unused time on confirmation. Editing prior diary entries does not replay the session.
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
