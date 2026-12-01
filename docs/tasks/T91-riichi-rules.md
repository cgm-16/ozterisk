---
reads:
  - docs/superpowers/specs/2026-11-23-riichi-prototype-design.md  # §3 rules, §4 state and reducer, §8 testing
  - docs/superpowers/plans/2026-11-28-riichi-prototype.md  # global constraints, review focus
  - src/game/types.ts
  - src/game/balance.ts
  - src/game/selectors.ts
  - src/game/gameReducer.ts
  - src/test/fixtures.ts
  - docs/research/game-modes/06-riichi/sims/riichi-sim.ts  # the trace experiment
---

# T91 — Riichi rules in the reducer

```yaml
task_id: T91
title: Riichi rules in the reducer
milestone: M9 — Riichi Prototype
priority: P1
estimate: M
wave: W1
depends_on: []
parallel_safe: false
paths:
  - src/game/types.ts
  - src/game/balance.ts
  - src/game/balance.test.ts
  - src/game/selectors.ts
  - src/game/selectors.test.ts
  - src/game/gameReducer.ts
  - src/game/gameReducer.test.ts
  - src/test/fixtures.ts
  - docs/research/game-modes/06-riichi/sims/
```

## Why

Every rule in spec §3 lives in the reducer and its selectors, so the screen,
the keyboard and the playtest log can only ask, never decide. The research
numbers were measured on a harness that put its own riichi layer over the
Endless reducer; the cross-check proves the shipped rules account the same
way.

## Interfaces

**Consumes:** nothing new.

**Produces** (later tasks use exactly these names):

```ts
// src/game/types.ts
export type GameMode = "endless" | "classic" | "riichi";
export interface RiichiRide { /** Correct answers in this ride. */ answers: number; pot: number; }
export interface RiichiState { points: number; bestTsumo: number; ride: RiichiRide | null; }
// GameState gains: riichi?: RiichiState  (set exactly when mode is "riichi")
// RoundResult gains:
//   banked?: { pot: number; byLimit: boolean }  // this feedback banked, by Tsumo or the limit
//   bust?: { pot: number }                      // the pot a bust lost (0 if no answers yet)
//   lockedDiscard?: Tile                        // the rail tile the lock dropped
// GameAction gains: { type: "DECLARE_RIICHI" } | { type: "CALL_TSUMO" }

// src/game/balance.ts
export const RIICHI_STAKE = 1;
export const RIICHI_RIDE_LIMIT = 5;

// src/game/selectors.ts
export function isEndlessRules(mode: GameMode): boolean;                    // endless or riichi
export function getRiichiGain(answer: number, stake = RIICHI_STAKE): number; // stake × 2^(answer−1)
export function getRiichiPot(answers: number, stake = RIICHI_STAKE): number; // stake × (2^answers − 1)
export function canDeclareRiichi(state: GameState): boolean;
export function canCallTsumo(state: GameState): boolean;

// src/test/fixtures.ts
export function makeRiichiState(base: GameState, riichi?: Partial<RiichiState>): GameState;
// { ...base, mode: "riichi", riichi: { points: 0, bestTsumo: 0, ride: null, ...riichi } }
```

`canDeclareRiichi` is true exactly when: mode is `"riichi"`; `ride` is null;
`points >= RIICHI_STAKE`; `inventory.length >= 2`; and either phase is
`"overflow"`, or phase is `"feedback"` with `lastResult.banked` and
`lastResult.discarded` both unset. `canCallTsumo` is true exactly when mode
is `"riichi"`, phase is `"feedback"`, and `ride.answers >= 1`.

## Steps

- [ ] **1. Failing selector and dial tests.** In `selectors.test.ts`, a
  `describe("Riichi selectors")`:
  - `isEndlessRules`: true for `"endless"` and `"riichi"`, false for `"classic"`.
  - `getCapacity("riichi", n)` is `10` for `n` in `[0, 1, 2, 50]`.
  - `[1, 2, 3, 4, 5].map((k) => getRiichiGain(k, 1))` is `[1, 2, 4, 8, 16]`;
    with stake 3, `getRiichiGain(k, 3)`, `[3, 6, 12, 24, 48]`. At the
    default stake, `getRiichiGain(k)` is `RIICHI_STAKE * getRiichiGain(k, 1)`
    for each `k`.
  - `[0, 1, 2, 3, 4, 5].map((k) => getRiichiPot(k, 1))` is `[0, 1, 3, 7, 15, 31]`;
    with stake 3, `getRiichiPot(k, 3)`, `[0, 3, 9, 21, 45, 93]`. At the
    default stake, `getRiichiPot(k)` is `RIICHI_STAKE * getRiichiPot(k, 1)`
    for each `k`.
  - `canDeclareRiichi`: true on
    `makeRiichiState(makeFeedbackState(eq), { points: RIICHI_STAKE })` and on
    the same over `makeOverflowState`. False, one test each, for: an Endless
    feedback state; `points: RIICHI_STAKE - 1`; a one-tile inventory; `ride` set;
    `lastResult.banked` set (`byLimit` false, and true); `lastResult.discarded`
    true; phase `"answering"`; phase `"gameOver"`.
  - `canCallTsumo`: true in feedback with
    `ride: { answers: 1, pot: getRiichiPot(1) }`. False
    with `answers: 0`; with no ride; in overflow; in answering; in Endless.

  In `balance.test.ts`, a `describe("Riichi break-even")`:

  ```ts
  it.each([1, 3])("keeps riding at break-even at stake %i", (stake) => {
    for (let k = 1; k < RIICHI_RIDE_LIMIT; k++) {
      expect(getRiichiPot(k, stake) + stake).toBe(getRiichiGain(k + 1, stake));
    }
  });
  it("keeps the riichi dials well formed", () => {
    expect(Number.isInteger(RIICHI_STAKE) && RIICHI_STAKE >= 1).toBe(true);
    expect(Number.isInteger(RIICHI_RIDE_LIMIT) && RIICHI_RIDE_LIMIT >= 1).toBe(true);
  });
  ```

- [ ] **2. Failing reducer tests.** In `gameReducer.test.ts`, a
  `describe("Riichi")`, using `makeRiichiState`. A refused action returns the
  same object (`toBe(state)`). Write `S` for `RIICHI_STAKE` and `pot(k)` for
  `getRiichiPot(k)`: every expectation below is built from them, so it holds
  at any stake (the values in brackets are stake 1's).
  - `START_RUN` with `mode: "riichi"` sets `riichi` to
    `{ points: 0, bestTsumo: 0, ride: null }`; with `"endless"`, `riichi` is
    `undefined`. `RESTART_RUN` from a Riichi game over with
    `{ points: 9, bestTsumo: 7, ride: null }` returns the fresh value.
  - `DECLARE_RIICHI` in feedback with `points: S`: `points` 0, `ride`
    `{ answers: 0, pot: 0 }`, phase still `"feedback"`, inventory and
    `lastResult` unchanged. With `points: S - 1`, and in Endless:
    `toBe(state)`.
  - **Declare in overflow, then discard (review focus 1).** On a Riichi
    `makeOverflowState` with `points: S`: `DECLARE_RIICHI` keeps phase
    `"overflow"` and the inventory; the `TOGGLE_DISCARD` that completes the
    mark gives phase `"feedback"`, `lastResult.discarded` true, `ride`
    `{ answers: 0, pot: 0 }`, and both `canDeclareRiichi` and `canCallTsumo`
    false.
  - A correct answer outside a ride: `points` and `score` each +1.
  - Riding from `{ answers: 0, pot: 0 }`, four correct answers in turn give
    pots `pot(1)`–`pot(4)` [1, 3, 7, 15] and `answers` 1–4, `points` +1 each.
  - **The limit.** From `ride: { answers: 4, pot: pot(4) }`, `points: 6`, one
    correct answer: `points` `6 + 1 + pot(5) + S` [39], `bestTsumo` `pot(5)`
    [31], `ride` null, `lastResult.banked` `{ pot: pot(5), byLimit: true }`.
  - **Tsumo.** From feedback with `ride: { answers: 2, pot: pot(2) }`,
    `points: 5`, `bestTsumo: pot(5)`: `CALL_TSUMO` gives `points`
    `5 + pot(2) + S` [9], `bestTsumo` unchanged, `ride` null, `banked`
    `{ pot: pot(2), byLimit: false }`; a following `DECLARE_RIICHI` is `toBe`
    that state; after `NEXT_ROUND`, `lastResult` is null. From `bestTsumo: 0`,
    the same call sets it to `pot(2)`. With `answers: 0`: `toBe(state)`.
  - **Bust.** From answering with `ride: { answers: 2, pot: pot(2) }`,
    `points: S + 3`, `SUBMIT_INCORRECT`: `ride` null, `lastResult.bust`
    `{ pot: pot(2) }`, `points` unchanged, and `canDeclareRiichi` true on the
    result. From `{ answers: 0, pot: 0 }`: `bust` `{ pot: 0 }`.
  - **The lock.** Riding, a 10-tile hand, a one-tile answer with two reward
    tiles (11 arrive): phase `"feedback"`, inventory length 10,
    `lastResult.lockedDiscard` equals `{ ...lastReward, isNew: true }` and is
    not in the inventory, `lastResult.discarded` undefined. The same answer
    outside a ride gives phase `"overflow"`, as in Endless.
  - **Exactly one tile drops.** Riding, a full 10-tile rack, a one-tile
    answer: the inventory is the nine tiles left after the answer plus the
    first reward, sorted, and the only arrival missing is the newest, the
    second reward.
  - **The fifth answer overflows (review focus 3).** From
    `{ answers: 4, pot: pot(4) }` with a 10-tile hand: one transition gives
    `lockedDiscard` set, `banked` `{ pot: pot(5), byLimit: true }`, `ride` null,
    phase `"feedback"`, and `canCallTsumo` false.
  - **No declaring means points equal score.** A Riichi run of three correct
    answers and one miss, never declaring: `riichi.points === score === 3`.
  - **A correct answer never ends a run.** Riding, a one-tile hand answering
    `1 × 1` with two rewards, then `NEXT_ROUND` with a two-digit equation:
    phase `"answering"`. (Two tiles are always left, so a ride ends only on a
    bust; spec §3, End.)

- [ ] **3. Run them and record the failures.**
  `npx vitest run src/game --reporter=default`. Expected: FAIL. Record the
  actual first failure; it is likely `makeRiichiState is not a function`,
  since every Riichi test builds its state with it. Vitest strips types, so
  a missing selector fails as `… is not a function`, and an unknown action
  reaches the reducer's default case, which returns the action itself, not
  the state. `npm run typecheck` names the missing types.

- [ ] **4. Types, dials, fixture.** `types.ts` and `fixtures.ts` per the
  Interfaces block. In `balance.ts`, both dials under JSDoc blocks in the
  file's style (purpose, `Economy:`, `Range:`), with the effects from spec
  §4.5's table.

- [ ] **5. Selectors.** Per the Interfaces block. `getCapacity` returns
  `INVENTORY_CAPACITY` when `isEndlessRules(mode)`. No other mode check in
  `src/game` changes: `isAtClassicFloor`, the reducer's face guard and
  `generateRewardTiles` already treat any non-Classic mode as Endless.

- [ ] **6. Reducer.**
  - `freshRunState` adds `riichi: { points: 0, bestTsumo: 0, ride: null }`
    only when the mode is `"riichi"` (spread a conditional, so Endless and
    Classic states keep no `riichi` key).
  - `SUBMIT_CORRECT` in Riichi: points +1; when riding, `answers` +1 and
    `pot += getRiichiGain(answers)`. When riding and `overflowCount > 0`,
    keep the sorted `arrived.slice(0, fits)` as the inventory, set
    `lastResult.lockedDiscard = arrived[fits]` under a one-line comment that
    an Endless-rules overflow is exactly one tile, and set phase
    `"feedback"`. Then, at `RIICHI_RIDE_LIMIT` answers, bank as Tsumo does
    with `byLimit: true`.
  - `SUBMIT_INCORRECT` in a ride: `ride` null, `lastResult.bust = { pot }`.
  - `DECLARE_RIICHI`: `if (!canDeclareRiichi(state)) return state;`, then
    `points − RIICHI_STAKE`, `ride: { answers: 0, pot: 0 }`.
  - `CALL_TSUMO`: `if (!canCallTsumo(state)) return state;`, then
    `points + pot + RIICHI_STAKE`, `bestTsumo = max(bestTsumo, pot)`,
    `ride: null`, `lastResult.banked = { pot, byLimit: false }`.
  - One private `bankRide(riichi, byLimit)` helper serves both banks.
  - `NEXT_ROUND`, `TOGGLE_DISCARD`, `RESTART_RUN` need no change.

- [ ] **7. Run the game tests.** `npx vitest run src/game --reporter=default`.
  Expected: PASS, with the Endless and Classic tests untouched.

- [ ] **8. The sim still reproduces.**
  ```bash
  node docs/research/game-modes/_runner/run.mjs docs/research/game-modes/06-riichi/sims/riichi-sim.ts limit 10000 90000 lock 5 > "$TMPDIR/limit5.txt"
  cmp "$TMPDIR/limit5.txt" docs/research/game-modes/06-riichi/sims/limit5-lock-fresh-10000.txt
  ```
  Expected: no output from `cmp`. (It takes minutes; run it in the
  background.)

- [ ] **9. The cross-check (spec §8).**
  - In `riichi-sim.ts`, a `trace` experiment:
    `trace <runs> <seed>` plays THRESH `q≥0.5 myopic×1` at skill 0.95, stake 1,
    limit 5, lock on, and prints JSON lines: one `start` line per run (the
    opening inventory and equation), then one line per round with the picked
    tile ids, whether it was right, the reward tiles, the discard's tile id
    (or null), the decision (`declare`, `bank`, `limit` or none), the next
    equation, and the sim's `points` after the decision. It must leave every
    other experiment's output unchanged (step 8 reruns after it).
  - A new `sims/replay-trace.ts`, run through the same runner with the trace
    file as its argument. It replays each run on the real reducer in Riichi
    mode with no randomness: `START_RUN`, `SELECT_TILE` per id, the submit,
    then a `DECLARE_RIICHI` before the discard's `TOGGLE_DISCARD` when the
    round's decision was `declare` and it overflowed, otherwise the decision
    in feedback; then `NEXT_ROUND`. In a ride it checks the lock dropped the
    traced tile. At every round it compares `riichi.points` to the trace's.
    It prints `runs R · rounds N · mismatches M`.
  - Run `trace 20 90000` into `sims/trace-20.jsonl` and replay it. Expected:
    `mismatches 0`, with at least one limit bank, one Tsumo, one bust and
    one lock drop among the rounds (the script prints these counts).
  - Must fail: replay a copy of the trace with one `points` value changed.
    Expected: `mismatches 1` or more. Do not commit the copy.
  - Save the replay's output as `sims/crosscheck-20.txt`. Rerun step 8.

- [ ] **10. Gates.**
  `npm run lint && npm run typecheck && npm test && npm run build`, then
  `npx vitest run --reporter=default` and read every line: no warnings.

- [ ] **11. Commit.**
  ```bash
  git add src/game src/test/fixtures.ts docs/research/game-modes/06-riichi/sims
  git commit -m "feat(riichi): Riichi's rules in the reducer, with its stake and ride limit" \
    -m "Task: T91" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU"
  ```

## Acceptance gate

- The focused tests above pass, and the Endless and Classic tests pass
  unedited.
- `cmp` reports the sim unchanged; the cross-check reports
  `mismatches 0`, and its perturbed copy reports a mismatch.
- Lint, typecheck, full suite and build are green, with clean output.
- The word "playtest" appears in no code or comment this task writes: T96
  greps for it.
