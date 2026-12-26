# General-purpose Trigger system

## Goal
Any registered event producer may cause a named, permitted protocol to execute when explicit conditions hold. A trigger does not know the meaning of Todo, Diary, Column, Daily, GPS, or any other module. The Librarian remains the only coordinator/writer. No dynamic code evaluation, external service, machine-authored diary text, or automatic commitment.

## Existing foundation
This branch starts from Daybook 0.10.1 (codex/daybook-diary-to-daily-0101, 1b1c92871b88f8f7bbf9376963625113eed2d37f), not desktop main. The mobile app compiles registered operations and protocol workflows in docs/protocol-engine.mjs; docs/coordinator.mjs dispatches them inside the atomic IndexedDB transaction in docs/storage.mjs. Keep this design and the existing public dispatch return values.

## Proposed stages
1. Declarative trigger definitions in a separate file. Compile and validate references and conditions at startup. Sources are named event routes and named derived events; targets are registered two-argument workflows (book,payload). No remote or arbitrary code. Deterministic order.
2. Integrate into protocol execution: evaluate after successful primary workflow using its input, result and state. A trigger executes a target workflow with explicit argument bindings. Start with one-hop dispatch; do not silently introduce recursive cascades. Record trigger/workflow names in the existing transaction trace. Fail atomically if a triggered operation fails. Queries and library restore must not run mutation triggers by accident.
3. Build generic derived-event emission from actual changes, including Todo completion via Diary and session review, not only button clicks. Design causal provenance, bounded queue, duplicate prevention and replay safety before enabling cascades. Never trigger on historical imports without explicit permission.
4. Add dependency/pre-todo example (find reading materials -> study French) and conditional suggestion (workout completed -> suggest bathing), using real transitions, not title guessing. Keep daily recurrence behavior unchanged until deliberately migrated.
5. Introduce clock, location and other registered producers; optional cross-event conditions/state; reusable procedures; seasons as temporary written changes within protocol execution. User retains control over suggestions.
6. Offline cache, catalogue and complete regression checks; keep branch unpublished until explicit approval.

## Decisions to preserve
- One personal activity at a time; other reality layers can overlap.
- Rules interpret user text; protocols specify when/how functions are used.
- All conditions and action bindings must be explicit and inspectable; unknown data must not be invented.
- Do not rewrite the Diary or manufacture emotion, personal opinions or judgments.
- Keep groups/tags, timely opportunities, time budgets, Columns and question filtering as future UI scope; no separate movie-list app.
- Do not merge or publish unfinished work.

## Implemented configuration shape (checkpoint 1)

In docs/triggers.mjs, sources and targets explicitly allow registered dispatch names and two-input workflow names respectively. Example (illustrative, not activated):

```js
export const triggers = {
  sources: ['example:received'],
  targets: ['example.handle'],
  definitions: [{
    id: 'example-ready', on: 'example:received', run: 'example.handle',
    when: [{ref: 'result.ready', op: 'eq', value: true}],
    payload: {recordId: {ref: 'result.id'}}
  }]
}
```

Conditions are ANDed and support exists, eq, contains (array membership), lt/lte/gt/gte (finite numbers). Unknown fields do not satisfy comparisons. References can start at event, payload, result or book. Bindings are copied; missing bound values fail the transaction. Trigger actions run in declaration order; all matching and bindings read the same post-primary state. Targets are workflows, not newly dispatched events. This is intentionally one-hop until causal chains are designed. No triggers are enabled yet.

## Implemented derived source (checkpoint 2)

The generic `record:changed` event producer compares registered lists before and after a durable mutation. The event payload contains `kind`, `id`, `before`, `after`, `operation` (create/update/remove), `origin` and `eventId`. Position metadata is included when present. Each event ID is deterministically formed from the submission ID, event name, kind and record ID. No derived events are synthesized from restore or undo. Read-only UI dispatch does not run the derived-event producer. This captures actual transitions rather than guessing what the source UI button meant.

For Todo completion use a trigger condition on payload.kind = tasks, payload.before.status = Open and payload.after.status = Completed. All other list types can reuse this source, without a new trigger-engine case. This also catches confirmed Diary actions and reviewed sessions. Completing an already completed task fails in its normal protocol; reopening is not completion.

Derived actions execute in the same storage transaction as the original mutation, so an action failure discards all record changes from that submission. The storage transaction double verifies rollback, history, traces and recovery without duplicate follow-up. The existing FIFO queue consumes the job atomically with effects. There is one derived batch, not an unlimited chain; additional effects do not recursively produce events yet. A primary route can have immediate actions, and the change batch observes its resulting state. Actual triggers remain disabled in the shipped configuration on this branch.

## Implemented bounded chains (checkpoint 3)

This supersedes the single-batch restriction described above. Direct workflow invocation still does not dispatch a named event recursively. Instead the Librarian compares each resulting book state to the previous wave and generates the next batch of generic record changes. Decisions and argument bindings in a batch are planned before its actions. A change event ID contains the durable job ID, wave, event name, record kind and record ID; duplicate event IDs and duplicate (event ID, trigger ID) invocations are rejected. No-op actions end the chain if there are no resulting changes. A later batch can invoke a different protocol, or the same protocol in response to a genuinely new transition.

Limits are intentionally conservative engineering defaults, not user-facing life constraints: 16 derived action waves, 2048 derived record events, 256 derived actions per durable job. A further inert batch may be examined; further actions fail. These bounds catch cyclic automation and excessive fan-out, rolling back the whole submission, not committing a partial cascade. Primary event actions remain finite by the configured rule list. Trigger invocation and failure traces are part of the normal durable job log. No replay of completed jobs. A failed transaction leaves no effects; subsequent fresh submissions are separate jobs.

Tests cover a second workflow triggered by a first workflow's record creation, a no-op match terminating, and a cyclic configuration being rolled back in the existing storage transaction double. The configuration remains empty; no automatic feature is enabled.


## Active conditional protocols (checkpoint 4)

Integrated with 0.12.0 Progress & Living Diary rather than replacing it. The actual declarations in `docs/triggers.mjs` now activate two independent target workflows on the same generic record-change source:
- A Todo tagged `after-workout-bathe` changes from Open to Completed: offer “Bathe”. The persisted suggestion is keyed by rule/source kind/source ID. It never creates a Todo, reserves a time or asserts completion until the user acts. Accept creates an unscheduled linked Todo; Dismiss remains recorded; reopening the source hides a pending offer until completion, with no duplicate.
- Preparation completion/reopening reconciles dependent Todos. Any open prerequisite prevents automatic suggestions and ordinary completion of the dependent. Completing all prerequisites unlocks it, including an ordinary tentative ghost if a duration is known. Reopening removes unconfirmed ghosts; existing explicit plans and observed time are preserved. Links use IDs; duplicate links, deletion of referenced preparation, and loops are rejected.

User entry points: Feather → Suggestions, Todo → Preparation, standard tag editor, Daily → Link bathing to workouts. New starter routines use the workout marker rather than a separate bathing interval. Legacy starter migration requires a tap; existing bathing Todos/history are not deleted. Restoring backup or undo does not backfill triggers.

The config is a registered, allowlisted declaration file. A user-facing arbitrary rule editor, clock/location event producers, cross-event predicates, and opportunities ranking remain unfinished. Testing is Node-based including simulated durable storage; real iOS behavior still needs verification.
