# Trigger system progress

- Base: mobile Daybook 0.10.1, commit 1b1c92871b88f8f7bbf9376963625113eed2d37f.
- Branch: codex/general-trigger-system.
- [x] Create isolated branch and record agreed architecture.
- [x] Implement declarative trigger compiler and tests.
- [x] Integrate with protocol compiler and coordinator without breaking existing routes.
- [x] Add generic record-change source, with durable origin identity and before/after facts.
- [x] Verify button, confirmed Diary, and reviewed-session completion all produce the same trigger opportunity.
- [x] Verify rollback and recovery using existing storage transaction double.
- [x] Build bounded multi-wave derived trigger cascades; test no-op termination, chained triggers and cyclic rollback.
- [x] Update offline cache and catalogue; baseline 156/156, checkpoint 1 162/162, checkpoint 2 168/168, checkpoint 3 171/171 tests pass on Node 24.
- [x] Implement actual conditional suggestion and pre-todo protocols; integrate with 0.12.0.
- [ ] Add user-editable trigger definitions, clock/location producers, cross-event conditions, procedures and seasons in further stages.
- [ ] Check on real iOS IndexedDB and await explicit approval before publishing.

## Historical checkpoint 3
Trigger definitions use explicit source and target allowlists, ordered conditions and arguments. The Librarian can evaluate generic record:changed events after durable mutations. Each event includes record kind/id, before/after, operation, origin, wave and deterministic eventId based on the durable job ID. Restore/undo does not derive changes; direct dispatch of a derived event is rejected. Within each wave, all matches and arguments are planned before executing. Resulting record changes become the next wave, FIFO by wave and deterministic record/definition order; stop on no change or no matches. Defaults bound derived automation per job to 16 action waves, 2048 record events and 256 actions. Limit violations fail the whole submission. The existing atomic transaction commits effects and traces or discards them together. Active triggers remain empty; no schema migration, UI change, or automatic suggestions.

## Historical checkpoint 3 next step
Add a real, opt-in conditional suggestion protocol. Decide suggestion data representation and explicit acceptance/dismissal without committing timeline time, and reuse existing Todo primitives and tags. Example: a user-tagged workout transitions Open -> Completed; check whether a bathing suggestion already exists and suggest one, only once per completion. Do not guess from titles. Test duplicate suppression, reopening, trigger replay, acceptance/dismissal, and existing Diary/Timeline links. Next add pre-todo dependencies: finishing all preparation prerequisites makes the dependent task eligible without accepting a ghost block. Build as new registered operations/protocols and declaration files, not engine-specific branches. Then clock/location producers and user editing. Do not automatically activate anything without agreement.

The 0.11 Living Diary patch and 0.10.2 Full-Day Timeline patch are intentionally not included. Direct Git clone failed due to environment TLS; mobile source was fetched from the confirmed commit using GitHub tools and byte-size verified. Branch commits use the GitHub tree/commit/ref API. Tests use Node and a storage transaction double, not actual iOS.


## Checkpoint 4

Base updated to published 0.12.0 (merge 93842f91f07c23d1fb07b3ff01c7ef9d08067d67). Active conditional suggestions and prerequisite reconciliation are implemented. See mobile/TRIGGERS.md for semantics. Next: add additional registered producers, user-editable definitions, and contextual opportunity selection.
