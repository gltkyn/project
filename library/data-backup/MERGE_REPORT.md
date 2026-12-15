# Merge report: data1 + data2 + data3

## Result

| File | data1 | data2 | data3 | Merged |
|---|---|---|---|---|
| todos.json | 6 | 1 | 0 | **7** |
| messages.log | 2 | 0 | 0 | **2** |
| events.log (non-blank lines) | 192 | 44 | 20 | **256** |
| history.jsonl | 14 | - | - | **14** (verbatim) |
| `*.v0.bak` backups | 3 | - | - | **3** (verbatim, in `backups/`) |

Nothing was dropped or overwritten. The check script confirmed that every source todo, message and event line is present, that event JSON payloads are unchanged, and that `history.jsonl` and the `.bak` files are byte-identical to the originals.

## Layout

- `data/` is the merged app data folder (`todos.json`, `counters.json`, `messages.log`, `events.log`, `history.jsonl`), all in the version 1 format.
- `backups/` holds the three version 0 backups from data1.
- `provenance/` shows where everything came from: `todos_map.json` and `events_map.tsv` (new event id -> source folder, source line, original id).

## Decisions

1. **Todo id clash.** data1 and data2 both had a `todo-1`, with different content. data1's six todos keep ids 1-6. data2's "hello" became `todo-7`. `next_todo` is now 8.
2. **Event ids.** Each folder restarted its `evt-N` numbering at 1, so the ids were renumbered 1-186 in one sequence. The 70 old plain-text lines from the pre-id app version have no id and were kept verbatim.
3. **Event order.** Events are sorted by timestamp, not by folder. data1 was used again on 15 Nov, after data2's session on 14 Nov, so strict folder order would have scrambled the timeline.
4. **Counters.** `next_evt` is 186 (the last id used, which is how the app treated it in every source file). `next_msg` stays 1, as in all sources.
5. **Todo statuses** use data1's latest `todos.json`, where all six are Completed. The earlier states are in `backups/todos.json.v0.bak`.

## Things worth knowing

- **Messages may not load in the app.** Every boot after the version 1 migration logged `msg-load count 0`, even though data1's `messages.log` has two messages. They are safe in the file, but the 0.1.0 app may not be reading them, so check this before saving new messages.
- **`history.jsonl` is from an older app version.** It has 14 entries with no timestamps, and its entry ids 1-9 (titles "todo", "hell", "new", "a") match none of today's todos. Those old todos exist only as these records. It is kept as its own file and not mixed into `events.log`.
- **A possible earlier loss, before this merge.** At 15:54 on 14 Nov, the app hit `todo-load-error: missing field id` and reseeded its six default todos. Whatever `todos.json` held before that is not in the zip. The 15:29 session logs show the same titles as the seeds, so probably little was lost, but it can't be confirmed from these files.
- **Old counters inside event payloads.** The `next_evt` values inside `session-start` payloads reflect the pre-merge numbering. They were left untouched on purpose.
- `releases/0.1.0/project` is an executable and was neither run nor included.
