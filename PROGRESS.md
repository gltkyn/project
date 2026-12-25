# Trigger system progress

- Base: mobile Daybook 0.10.1, commit 1b1c92871b88f8f7bbf9376963625113eed2d37f.
- Branch: codex/general-trigger-system.
- [x] Create isolated branch and record agreed architecture.
- [x] Implement declarative trigger compiler and tests.
- [x] Integrate with protocol compiler and coordinator without breaking existing routes.
- [x] Configure offline cache and regenerate catalogue.
- [x] Baseline 156/156 and foundation 162/162 mobile tests pass on Node 24.
- [ ] Add derived transitions, safe chaining and replay checks.
- [ ] Implement first real trigger protocols.
- [ ] Run full regression again and await explicit approval before publishing.

## Current checkpoint
The engine now accepts an optional triggers configuration with explicit source and target allowlists and ordered definitions. A matching trigger invokes a registered (book,payload) workflow once after primary dispatch. Conditions and payload bindings use safe own-property references; all siblings are planned before any sibling runs. The existing transaction contains all effects plus trace entries. Active definitions remain empty. No schema migration, UI change, Daily change, or automation is active.

## Exact next step
Create a generic derived event producer based on domain state transitions, preferably reusing storage's before/after record comparison or a pure transition helper shared by the coordinator. Detect actual Open -> Done changes regardless of whether caused by diary, session review, or button. Do not generate derived events from library:restore, read-only queries, or pre-existing imported history. Add tests for each origin, reopening, duplicate suppression, and rollback. Design bounded causal cascades and stable event identities before enabling trigger chains. Then add a real conditional suggestion protocol (workout -> bathing), and pre-todo release. Do not hard-code either in the engine.

The 0.11 Living Diary patch and 0.10.2 Full-Day Timeline patch are intentionally not included in this starting branch. Direct Git clone failed due to environment TLS; mobile source was fetched from the confirmed commit with GitHub tools and byte-size verified. GitHub commits are created atomically using a tree, commit and branch ref update.
