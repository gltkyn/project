# Daybook 0.1

A small, device-local web app. It starts on Diary, between Timeline and Todo. Done follows Todo. Swipe sideways, use the four dots, or press Left and Right outside an editor. Scroll vertically within a page.

## Use

- Submit plain text to save a timestamped entry. Shift + Enter inserts a new line on a hardware keyboard. Swipe up for history. Tap an entry to edit it or make a linked Todo or Done.
- Tap the feather before submitting to also create a Todo, Done or time block. Diary keeps the original text. A manually created block is independent unless linked to a Todo.
- Tap a Todo's calendar to schedule it. Tap its circle to finish. The Done record gets the completion timestamp and keeps the link to the Todo. Reopen with the check in Done. Scheduled intervals are kept as planned, even when completion was early or late.
- Tap a free hour or + on Timeline to create a block. Tap the block to edit. An earlier end time means the next day. Times use device local time. Blocks cannot overlap. Now jumps to the current day and time.
- Removing a Diary entry or an open Todo keeps its dependent records and clears their links. Undo is available immediately after edits and removals. Keep backups for long term recovery.

## iPhone

Serve the contents of the app directory over HTTPS. In Safari use Share → Add to Home Screen, enable Open as Web App when offered, and tap Add. Launch the installed app online once before taking it offline. Check the offline status under the feather → Backup and restore. Test a launch in airplane mode before relying on offline access.

Use the same installed app each time. The installed web app, browser tabs, private browsing and different addresses can have separate storage. Data is held locally in IndexedDB and clearing site data can destroy it. Save a private backup before changing hosts, reinstalling or clearing storage. Restore validates the file and asks before replacing the current records. Files are unencrypted. Anyone with access to the unlocked app can read the records.

## Development

The browser implementation is independent of the Linux daemon. It does not import or sync existing library data. The shared model handles IDs, links and record transitions. The storage module commits one validated snapshot per change. The UI uses explicit choices for input routing. No remote APIs, telemetry, build tools or third-party packages are used.

Run `node --test mobile/tests/*.mjs` on Node 22+ from the repository root. Serve locally with `python3 -m http.server 8080 --bind 127.0.0.1 --directory docs` and visit http://127.0.0.1:8080/. Increment the cache key in sw.js with each release, then close all old tabs before testing an update.

For GitHub Pages, choose Deploy from a branch and select the branch containing these changes with /docs as its source. Only deploy the docs directory. Keep the repository root and runtime data out of web hosting.
