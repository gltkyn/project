# Daybook 0.2

A small, device-local web app. It starts on Diary, between Timeline and Todo. Done follows Todo. Swipe sideways, use the four dots, or press Left and Right outside an editor. Scroll vertically within a page.

## Use

- Submit plain text to save a timestamped entry. Shift + Enter inserts a new line on a hardware keyboard. Swipe up for history. Tap an entry to edit it or make a linked Todo or Done.
- Tap the feather before submitting to also create a Todo, Done or time block. Diary keeps the original text. A manually created block is independent unless linked to a Todo.
- Tap a Todo's calendar to schedule it. Tap its circle to finish. The Done record gets the completion timestamp and keeps the link to the Todo. Reopen with the check in Done. Scheduled intervals are kept as planned, even when completion was early or late.
- Tap a free hour or + on Timeline to create a block. Tap the block to edit. An earlier end time means the next day. Times use device local time. Blocks cannot overlap. Now jumps to the current day and time.
- Removing a Diary entry or an open Todo keeps its dependent records and clears their links. Undo is available immediately after edits and removals. Keep backups for long term recovery.

## Offline interpreter

The feather defaults to **Interpret Diary**. The app runs the rules once on submit. To bypass them for one entry, select **Diary only** before writing. To inspect an entry later, open Diary history, tap the entry and choose **Inspect words and actions**. Save edits before inspecting. Editing a source leaves its linked records alone.

- “I need to buy milk tomorrow.” adds a linked Todo with a date.
- “I’ll read tomorrow from 14:00 to 15:00.” adds the Todo and its block if the time is free. Undo keeps the Diary entry.
- “I need to go to school tomorrow and read there for three hours.” offers **Read at school** and a suggested free interval. Suggestions use quarter-hour starts between 09:00 and 21:00. Change the time, uncheck Timeline, keep only the Diary entry, or tap **Add both**. A proposal never reserves time before confirmation.
- “I bought milk.” logs Done. An exact match to an open Todo needs confirmation before completing it. Completed work with a clear past interval can also get a block.
- “I might call tomorrow.” opens review. “I didn’t call.” stays in Diary. Most unrecognised sentences also stay in Diary.
- Multiple supported actions can be approved independently. A new overlapping block is always rejected. A missing end or ambiguous time needs review. A bare “at 5” has no AM/PM. With a colon the clock uses 24-hour time unless AM or PM is present.

**How it was read** shows the source, matched cues, corrections, timing and individual words. The small bundled English dictionary covers common activities, inflections, contractions, places and time expressions. Rules support relative days, weekdays, ISO dates, simple ranges, numbers and durations. Relative dates use the original entry timestamp in the current device time zone. Explicitly quoted entries are left alone. There is no general understanding of English, cross-entry pronoun resolution, recurring scheduling or learned behaviour. Rules can miss intent or suggest incorrect actions. Notes over 16,000 UTF-16 units and clauses over 1,200 are saved without interpretation.

## iPhone

Serve the contents of the app directory over HTTPS. In Safari use Share → Add to Home Screen, enable Open as Web App when offered, and tap Add. Launch the installed app online once before taking it offline. Check the offline status under the feather → Backup and restore. Test a launch in airplane mode before relying on offline access.

Use the same installed app each time. The installed web app, browser tabs, private browsing and different addresses can have separate storage. Data is held locally in IndexedDB and clearing site data can destroy it. Save a private backup before changing hosts, reinstalling or clearing storage. Restore validates the file and asks before replacing the current records. Files are unencrypted. Anyone with access to the unlocked app can read the records.

Existing installations can get this version by opening online, closing all Daybook tabs and reopening. The feather → Backup and restore shows the version, engine and cache status. Hosting, initial authentication on a private host and updates require connectivity. The app has no diary upload, background interpreter, language-model service or remote dictionary. Keyboard, browser and OS services are outside the app’s control.

## Development

The browser app is independent of the Linux daemon and never imports its library. Rust provides UTF-8 offsets and token types through a small WebAssembly adapter with no host imports. The browser uses a JavaScript fallback if WASM is blocked. The English dictionary and grammar, local calendar rules, proposed actions, model transitions and IndexedDB transactions are separate modules. The page blocks outgoing script connections. The service worker precaches only the local app shell.

Run `node --test mobile/tests/*.mjs` on Node 22+ from the repository root. The bundled engine runs without a build. To regenerate it, add the Rust target with `rustup target add wasm32-unknown-unknown` and run `node mobile/build.mjs`. Serve only the app directory over HTTPS, or use `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs` for local development. Increment the cache key in sw.js with each release. Keep repository files and runtime data out of hosting.

For GitHub Pages, choose Deploy from a branch and select the branch containing these changes with /docs as its source. Only deploy the docs directory. Keep the repository root and runtime data out of web hosting.
