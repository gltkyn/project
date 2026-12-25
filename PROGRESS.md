# Trigger system progress

- Base: mobile Daybook 0.10.1, commit 1b1c92871b88f8f7bbf9376963625113eed2d37f.
- Branch: codex/general-trigger-system.
- [x] Create isolated branch and record agreed architecture.
- [x] Implement declarative trigger compiler and tests.
- [x] Integrate with protocol compiler and coordinator without breaking existing routes.
- [x] Add generic record-change source, with durable origin identity and before/after facts.
- [x] Verify button, confirmed Diary, and reviewed-session completion all produce the same trigger opportunity.
- [x] Verify rollback and recovery using existing storage transaction double.
- [x] Update offline cache and catalogue; baseline 156/156, checkpoint 1 162/162, checkpoint 2 168/168 tests pass on Node 24.
- [ ] Design bounded multi-stage causal cascades and cross-event/time conditions.
- [ ] Implement first actual conditional suggestion and pre-todo protocols.
- [ ] Check on real iOS IndexedDB and await explicit approval before publishing.

## Current checkpoint
Trigger definitions use explicit source and target allowlists, ordered conditions and arguments. A matching primary event triggers registered workflows; on durable mutation, the Librarian can additionally evaluate one batch of derived record:changed events. Each event has record kind/id, before/after, operation, origin and deterministic eventId based on the durable job ID. Restore/undo does not derive changes; direct dispatch of a derived event is rejected. All batch decisions are planned before sibling effects; no recursively derived batches. The existing atomic transaction commits effects and traces or discards them together. Active triggers remain empty; no schema migration, UI change, Daily change, or automatic new suggestions.

## Exact next step
Define a generic bounded causal event queue and duplicate policy before enabling chains. Distinguish an event ID (one durable fact change) from a trigger invocation identity (event ID + trigger ID); preserve FIFO with a bounded per-job event count, prevent repeated invocation on the same event, detect cyclic state-changing workflows and roll back the job rather than commit a partial cascade. Keep event source and target registration explicit and exclude query/import/restore. Add tests for independent triggers, no-op changes, cycle rejection, transaction rollback and restart. Then implement real conditional suggestions and pre-todo dependencies (with user-owned tag/condition data), including workout completion -> suggest bathing. Avoid automatically accepting a suggested block.

The 0.11 Living Diary patch and 0.10.2 Full-Day Timeline patch are intentionally not included. Direct Git clone failed due to environment TLS; mobile source was fetched from the confirmed commit using GitHub tools and byte-size verified. Branch commits use the GitHub tree/commit/ref API. Tests use Node and a storage transaction double, not actual iOS.
