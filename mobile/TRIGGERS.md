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
