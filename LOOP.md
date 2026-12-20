# Loop engineering

This repository is worked in verifiable loops: one tracked issue per loop, one
failing test first, one green verification gate, one commit.

## The loop

1. Pick the next `pending` issue in `loop/state.json` (or run
   `node scripts/loop.mjs next`).
2. Move it to `in_progress`.
3. Write or update an automated test that fails for the reported behaviour.
4. Implement the smallest coherent fix.
5. Run the verification gate:

   ```bash
   node scripts/loop.mjs verify <issue-number>
   ```

   The gate runs typecheck, lint, the full Vitest suite, and the production
   build, then appends a timestamped result to `loop/evidence.jsonl`. On a green
   run the issue is marked `done` in `loop/state.json`.
6. Commit the fix, its tests, and the updated loop state together. One issue per
   commit.
7. Before handing the branch back, run the end-to-end gate:

   ```bash
   node scripts/loop.mjs verify --e2e
   ```

   This builds, ensures a preview server is available on port 4173, and runs
   `e2e/e2e.mjs`.

## Verifiability rules

- Every behaviour change has automated coverage in `tests/` (or data validation
  tests for quest JSON changes). A comment-only change is not a fix.
- Do not mark an issue `done` without a green verification entry in
  `loop/evidence.jsonl` whose `head` + `dirty` state matches the change being
  committed.
- If an issue needs an external service that is unavailable, leave it
  `blocked` with a reason and a deterministic unit-level test of the contract
  instead of marking it done.
- `blocked` issues are skipped by `next`; revisit them when unblocked.
- UI changes must keep the e2e suite green; run the `--e2e` gate at least once
  per batch of UI changes.

## Commands

- `node scripts/loop.mjs status` — table of issues and statuses.
- `node scripts/loop.mjs next` — print the next pending issue key.
- `node scripts/loop.mjs verify <issue-number>` — run gates and record evidence.
- `node scripts/loop.mjs verify --e2e` — run all gates including e2e (no state
  change).
- `npm run verify` — alias for the unit/build gate.
- `npm run verify:e2e` — alias for the full gate including e2e.
