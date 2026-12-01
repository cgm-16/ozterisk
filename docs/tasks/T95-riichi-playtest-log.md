---
reads:
  - docs/superpowers/specs/2026-11-23-riichi-prototype-design.md  # §6 the playtest log, §6.1 protocol
  - docs/superpowers/plans/2026-11-28-riichi-prototype.md  # global constraints, review focus
  - docs/tasks/T91-riichi-rules.md  # Interfaces
  - src/app/App.tsx  # handleStart, handleRestart, handleNextRound
  - src/components/GameOverScreen/GameOverScreen.tsx  # Copy, the status region
  - src/services/sharing.ts  # copyResult
  - docs/research/game-modes/06-riichi/sims/riichi-sim.ts  # the coverage code, myopicBank
---

# T95 — The playtest log, its button and the scoring script

```yaml
task_id: T95
title: The playtest log, its button and the scoring script
milestone: M9 — Riichi Prototype
priority: P1
estimate: M
wave: W5
depends_on: [T94]
parallel_safe: false
paths:
  - src/app/playtestLog.ts
  - src/app/playtestLog.test.ts
  - src/app/usePlaytestLog.ts
  - src/app/App.tsx
  - src/app/App.test.tsx
  - src/components/GameOverScreen/
  - src/i18n/messages.ts
  - docs/research/game-modes/06-riichi/sims/
```

## Why

The kill test asks whether players call on strong racks, which needs each
rack's q at every call, and nobody can compute q by eye (spec §6). Ori
allowed this preview-only exception to `product.md` §1.17 on 2026-11-23. It
lives outside the reducer so T96 can delete it without touching a rule.

## Interfaces

**Consumes** (T91): `GameState.riichi`, `RoundResult.banked`, `.bust`,
`canDeclareRiichi`, `RIICHI_STAKE`, `getRiichiPot`, `getRiichiGain`. (T92):
the App driver `earnStakeAndDeclareSamples()` /
`earnStakeAndDeclareInOverflow`. (T94): `GameOverScreen`'s Copy and its
status region.

**Produces:**

```ts
// src/app/playtestLog.ts (pure)
export type PlaytestEvent = "correct" | "miss" | "bust" | "limit" | "tsumo";
export type PlaytestChoice = "declare" | "ride" | "tsumo" | "pass" | "none";
export interface PlaytestRecord {
  run: number; round: number; stake: number;
  rack: string;                 // the rack's digits, sorted, as one string: "0123567899"
  points: number;
  ride: RiichiRide | null;
  event: PlaytestEvent;
  choice: PlaytestChoice;
}
/** The record for a Riichi feedback state, read as the next equation is drawn. */
export function toPlaytestRecord(state: GameState, run: number): PlaytestRecord;
/** JSON lines, one record per line, in round order. */
export function formatPlaytestLog(records: readonly PlaytestRecord[]): string;

// src/app/usePlaytestLog.ts
export function usePlaytestLog(): {
  startRun(): void;                 // the next run's number, from 1 per page load
  record(state: GameState): void;   // keyed by run and round, so a repeat overwrites
  text(): string;                   // every run since the page loaded, in run and round order
};

// GameOverScreenProps gains
/** Preview only: returns the playtest log of every Riichi run since the page
 * loaded. Renders Copy playtest log, which calls it on click. */
playtestLog?: () => string;
```

`stake` is not in spec §6's field list. It is added so the scoring script
reads the stake Ori picks rather than assuming 1.

`text()` covers every run, not only the last, so a tester who presses Play
Again before the observer copies loses nothing. Each copy contains the one
before it, and the observer replaces the tester's file with the newest
(spec §6.1).

**Event**, first that holds: `lastResult.bust` → `bust`; `banked.byLimit` →
`limit`; `banked` → `tsumo`; `lastResult.kind === "correct"` → `correct`;
otherwise `miss`.

**Choice**, first that holds: `banked` and not `byLimit` → `tsumo`; `ride`
with `answers === 0` → `declare`; `ride` → `ride`; `canDeclareRiichi(state)`
→ `pass`; `lastResult.discarded` with `points >= RIICHI_STAKE` → `pass`;
otherwise `none`.

The second `pass` rule matters most. Outside a ride the hand usually sits at
10, so most correct answers overflow, and the call was offered in that
overflow (11 tiles held). The feedback after the discard advances on its own
and `canDeclareRiichi` is false there, so without the rule nearly every
declined call after a correct answer would read `none`, leaving mostly
post-miss racks in the `pass` pool and inflating criterion 1's gap. The sim
counts those rounds as eligible too.

Copy key: a new section, `playtest.copyLog`, exact text in spec §7.1.

## Steps

- [ ] **1. Failing tests.**
  - `playtestLog.test.ts`: one test per event and per choice rule above, on
    hand-built Riichi feedback states, including a declaration made in
    overflow and read after the discard (`choice: "declare"`, `rack` the
    post-discard hand), an overflow round with no declaration
    (`choice: "pass"`), the same with `points: RIICHI_STAKE - 1`
    (`choice: "none"`), and a limit bank (`event: "limit"`,
    `choice: "none"`). `rack` of a hand holding 0 1 2 3 5 6 7 8 9 9 is
    `"0123567899"`. `formatPlaytestLog` of two records is two JSON lines
    joined by `\n`.
  - `GameOverScreen.test.tsx`:
    - without `playtestLog`, no Copy playtest log button;
    - with it, the button renders after Copy;
    - clicking it calls `playtestLog`, writes the returned text through the
      clipboard dependency, and the status region reports the copy.
  - `App.test.tsx`, `Riichi` describe: a scripted run driven by T92's
    `earnStakeAndDeclareInOverflow(user)`, which earns `RIICHI_STAKE` points
    and declares. It then rides, banks, passes once in an overflow, and
    misses out. On game over, `Copy playtest log` writes exactly the
    expected JSON lines through the clipboard dependency, one per draw,
    including the draw that ends the run, and the status region reports
    the copy as Copy's does. The expected lines are computed from
    `RIICHI_STAKE`, `getRiichiPot` and the scripted loop (one record built
    per draw as the script plays), never written as literals. Then Play Again without
    copying, and a short second run to game over: its copy is the first
    run's lines, then the second's, `run` 1 then 2. Endless and Classic game
    overs render no such button.
  - **Review focus 5:** the same script under `renderApp(..., { strictMode: true })`
    writes the same lines.

- [ ] **2. Run them and record the failures.**
  `npx vitest run src/app src/components/GameOverScreen --reporter=default`.
  Expected: FAIL, no `playtestLog` module.

- [ ] **3. Implement** `playtestLog.ts`, `usePlaytestLog.ts` (records in a
  `useRef` map, no state, so recording never renders), the copy key and
  the GameOverScreen button (ghost, after Copy). In `App`: `startRun()` in
  `handleStart` and `handleRestart` when the mode is Riichi;
  `record(state)` at the top of `handleNextRound` when the mode is Riichi;
  `playtestLog={state.mode === "riichi" ? text : undefined}` on
  `GameOverScreen`, which calls it on click, so nothing reads the ref
  during render. Every new file opens with a comment that it is preview
  only and T96 deletes it.

- [ ] **4. Gallery.** None added: `riichi-game-over` renders without the
  log, and `CopyPressedOnMount` already covers the status region.

- [ ] **5. Run the tests.** `npx vitest run --reporter=default`. Expected:
  PASS, with no warning lines.

- [ ] **6. Share the sim's coverage code.**
  - Move the coverage block of `riichi-sim.ts` (`PRODUCTS` through `qOf`,
    with `counts` and `digitOf`) into `sims/coverage.ts`, imported by
    `riichi-sim.ts` and `score-playtest.ts`.
  - Move the bot's bank rule there too, beside it, as a function of q,
    pot, stake, the next answer's gain and the multiplier `m`. Keep the
    same expression with the same operand order:
    `(1 − q) × (pot + stake) > m × q × nextGain`. `myopicBank` calls it.
  - Rerun T91 step 8's `cmp`. Expected: no output.
  - Rerun `trace 20 90000` and diff the output against `sims/trace-20.jsonl`.
    Expected: no difference.
  - Rerun the replay on it. Expected: `mismatches 0`.

- [ ] **7. The scoring script,** `sims/score-playtest.ts`, run through the
  runner with one log file per page session as arguments. The tester is the
  file name up to its first dot, so `alice.jsonl` and `alice.2.jsonl` (the
  copies after a reload) are one tester, read in argument order. It refuses,
  naming the line, a file that holds the same line twice: that is a copy
  appended instead of replacing the last one. The script reads records in
  file order and never sorts by run or round. "After the second bust"
  includes the second bust's own record, whose choice was made in that
  bust's feedback. It computes q for each record's rack with `coverage.ts`, and
  prints:
  - pooled over every tester, mean q at `declare` and at `pass`, their
    difference, and `criterion 1 (rack-blind): DROP` when it is at most
    0.05, a negative difference included, else `keep`;
  - for each tester with at least two `bust` events, whether they declared
    after their second, and `criterion 2 (busts end the call): DROP` when
    most never did, else `keep`;
  - for reading: mean `answers` per banked ride, and how often a `ride` or
    `tsumo` choice disagrees with `coverage.ts`'s bank rule at `m = 1`
    (`(1 − q) × (pot + stake) > q × getRiichiGain(answers + 1, stake)`),
    with the record's own `stake`.
  - Criteria 3 and 4 come from the observer's notes and are not computed.

- [ ] **8. The script is seen right.** Commit a synthetic log in
  `sims/playtest-fixture/` (two testers) whose q values are computed by hand
  in a sibling note, `sims/playtest-fixture.notes.md`, which the script
  never reads, and its expected output in
  `sims/playtest-fixture.expected.txt`. Run the script on it and `diff`.
  Expected: no difference. Then change one rack in a copy and rerun.
  Expected: a difference. Then repeat one line in another copy and rerun.
  Expected: the script refuses it, naming that line. Do not commit either
  copy.

- [ ] **9. Gates.** `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.
  Nothing type-checks the sims: `tsconfig.app.json` includes `src` only,
  and the runner strips types. Running each sim script is its only check,
  so steps 6–8 run every one at least once: `coverage.ts` through both
  importers, `riichi-sim.ts`, `replay-trace.ts` and `score-playtest.ts`.

- [ ] **10. Commit.**
  ```bash
  git add src docs/research/game-modes/06-riichi/sims
  git commit -m "feat(riichi): a copyable playtest log on the preview, and its scoring script" \
    -m "Task: T95" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU"
  ```

## Acceptance gate

- The tests above pass, under StrictMode too.
- The sim still reproduces after the coverage move; the scoring script
  matches its expected output, changes when a rack does, and refuses a
  repeated line.
- All five gates are green, with clean output.
