# Project

> We need a body first. Then we can settle how that will be used.

This page is the primary source for Project’s architecture and build order. When older notes disagree, follow this page. The [project map](PROJECT.md) preserves detailed requirements and ideas. The [pseudocode](PSEUDOCODE.md) traces how work moves through the system.

## Three levels

1. **Basic functions do one job.** Give `add(list, item)` a list and an item. It has no reason to know whether the item is a Todo or a Diary entry. The same principle applies to `rm`, `del`, `list`, reading, writing, taking input and getting the time. A specialized function can turn a Todo and a time slot into a Block without deciding when to schedule it.
2. **Connections assemble the modules.** Take a named list from the shelf, pass it to a function, then return the result and save any changes. Diary, Todo, Done and Timeline emerge from these combinations. They share the same list operations. Only the Librarian accesses storage.
3. **Protocols decide what happens when.** A protocol names a circumstance and the operations to run in order. Changing when a Todo should appear on the Timeline belongs here. The underlying conversion stays the same.

**Librarian** is the collective name for the invisible work of fetching data, connecting functions, reading rules and running protocols across modules.

## Follow one example

Suppose “make a pie” takes 30 minutes at home. There is a free hour at home tomorrow from 20:00 to 21:00.

| Level | What it contributes |
| --- | --- |
| 1 | Given the Todo and 20:00–20:30, construct a linked Block. |
| 2 | Retrieve the Todo, pass it and the supplied slot to the converter, then store the result where Timeline can display it. |
| 3 | A scheduling protocol can choose the first compatible gap and request a ghost Block. The user can confirm it later. |

We can test the first two levels by supplying the slot ourselves. The scheduling policy can change later.

## Build the body first

1. Inventory existing functions and data types. Record each function’s inputs, outputs and side effects.
2. Implement and test missing basic operations independently.
3. Connect them into the four modules. Exercise each operation manually, including conversions between modules.
4. Build the protocol runner. Test it with a few simple protocols and verify the same results as manual calls.
5. Develop the **soul** over time. Expand diary interpretation, scheduling preferences, simulation and rules about the user’s routines.

For each change, describe the relevant connections in the map, trace them in pseudocode and verify them in code. An open question about behavior can stay open while we build the functions it will use.
