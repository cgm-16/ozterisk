---
reads:
  - docs/superpowers/specs/2026-11-23-riichi-prototype-design.md  # §7 the locked drop, feedback lines; §7.1 copy
  - docs/superpowers/plans/2026-11-28-riichi-prototype.md  # global constraints, review focus
  - docs/tasks/T91-riichi-rules.md  # Interfaces
  - docs/tasks/T92-riichi-table.md  # Interfaces, gallery labels, riichi-fit.spec.ts
  - docs/spec/ui-i18n.md  # §1.12 the rail, 8c
  - src/components/TileInventory/TileInventory.tsx  # departures, retire, the rail
  - src/components/FeedbackPanel/FeedbackPanel.tsx
  - src/components/GameScreen/GameScreen.tsx
---

# T93 — The locked drop on the rack, and the feedback lines

```yaml
task_id: T93
title: The locked drop on the rack, and the feedback lines
milestone: M9 — Riichi Prototype
priority: P1
estimate: M
wave: W3
depends_on: [T92]
parallel_safe: false
paths:
  - src/i18n/messages.ts
  - src/components/TileInventory/
  - src/components/FeedbackPanel/
  - src/components/GameScreen/
  - src/app/App.test.tsx
  - src/gallery/states.tsx
  - e2e/viewport.spec.ts
  - e2e/riichi-fit.spec.ts
```

## Why

The lock takes a tile without asking, so the player has to see which one
went, and the panel has to say what the round did to the pot. Today
`TileInventory` plays the `8c` exit only for a tile that left during a
discard, and a tile that never entered its `tiles` cannot be drawn at all.

## Interfaces

**Consumes** (T91): `RoundResult.lockedDiscard`, `.banked`, `.bust`,
`RIICHI_STAKE`. (T92): the gallery labels, `riichi-fit.spec.ts`'s span
reading and its guard.

**Produces:**

```ts
// src/components/TileInventory/TileInventory.tsx: TileInventoryProps gains
/** A tile that arrived and was dropped in the same transition (Riichi's
 * lock). Drawn once on the rail, leaving by 8c; never seated or counted. */
lockedDrop?: TileModel;
```

Copy keys, exact text in spec §7.1: `result.bust` (`{pot}`),
`result.bustEmpty`, `result.tsumo` (`{amount}`), `result.limit`
(`{amount}`), `result.locked`. `{amount}` is `banked.pot + RIICHI_STAKE`.

Gallery entries, added to `feedback`:

| id | label | State |
|---|---|---|
| `riichi-feedback-locked` | `Riichi — feedback after a lock drop` | reducer-built: riding with `{ answers: 1, pot: getRiichiPot(1) }`, a 10-tile hand, a correct one-tile answer; Tsumo offered |
| `riichi-feedback-bust` | `Riichi — feedback after a bust` | reducer-built: riding with `{ answers: 2, pot: getRiichiPot(2) }`, `points: RIICHI_STAKE`, an incorrect answer; Riichi offered again |

## Steps

- [ ] **1. Failing rack tests** in `TileInventory.test.tsx`:
  - With `mode: "readOnly"` and `lockedDrop` set, one cell with
    `data-departing` equal to the tile's id renders inside the rail, with
    the `cellDeparting` class, and `aria-hidden`; the seated tiles are
    unchanged and the dropped tile has no button.
  - Firing `animationEnd` on it removes it. Rerendering with the same
    `lockedDrop` does not draw it again; a different tile id does.
  - `animationcancel` retires it too, as it does a discard's departure.

- [ ] **2. Failing panel and screen tests.**
  - `FeedbackPanel.test.tsx`, en and ko, each line after the verdict and
    inside the live region (amounts are `pot + RIICHI_STAKE`, stake 1's in
    brackets):
    - `bust: { pot: 7 }` gives `result.bust` with 7; `bust: { pot: 0 }`
      gives `result.bustEmpty`;
    - `banked: { pot: 3, byLimit: false }` gives `result.tsumo` with
      `3 + RIICHI_STAKE` [4];
    - `banked: { pot: 31, byLimit: true }` gives `result.limit` with
      `31 + RIICHI_STAKE` [32];
    - `lockedDiscard` set gives `result.locked`.
    - **Review focus 3:** `banked` by the limit and `lockedDiscard` together
      give both lines, limit first.
  - `GameScreen.test.tsx`: a Riichi feedback whose `lastResult` carries
    `lockedDiscard` passes it to the rack (the departing cell renders), the
    reward count reads `Received 2 tiles` for a one-tile answer, counting
    the dropped tile, and Next Round and
    `` `Tsumo · bank ${getRiichiPot(1) + RIICHI_STAKE}` `` are offered. Firing
    the departure's `animationEnd` does not call `onNextRound`.

- [ ] **3. A failing App test** in the `Riichi` describe. The opening hand
  is 10, so correct answers outside a ride overflow: answer until `Points`
  reaches `RIICHI_STAKE`, press the Riichi button in that overflow, finish
  the discard with a digit key, and let the round
  advance (`finishDeparture()`). The next correct answer overflows inside
  the ride: the panel says the rack is locked, and after `finishDeparture()`
  the equation is unchanged and Next Round is still offered (the round
  waits). Then a miss in a later ride shows the bust line and leaves
  `Points` unchanged.

- [ ] **4. Run them and record the failures.**
  `npx vitest run src/components src/app --reporter=default`. Expected: FAIL,
  no `lockedDrop` prop and no lines.

- [ ] **5. Copy.** The five keys, en and ko, from spec §7.1.

- [ ] **6. Rack.** `TileInventory` draws `lockedDrop` as a rail cell built
  the way a discard's departing cell is (`cellDeparting`, `oz-slide-off`,
  `retire` on animation end or cancel), and keeps the rail rendered while
  it draws. It remembers the last retired id, so a rerender does not replay
  the exit. No new keyframe and no new CSS animation.

- [ ] **7. Panel and screen.**
  - `FeedbackPanel` reads the lines from `result` alone, in the order bust,
    tsumo, limit, locked.
  - `GameScreen` passes
    `lockedDrop={state.phase === "feedback" ? lastResult?.lockedDiscard : undefined}`,
    and adds `lastResult.lockedDiscard` to the `rewardTiles` it gives the
    panel, so the count includes it.

- [ ] **8. Gallery.** The two entries above. Bump `STATE_COUNT` from 33 to
  35.

- [ ] **9. Run the unit tests.** `npx vitest run --reporter=default`.
  Expected: PASS, with no warning lines.

- [ ] **10. Rerun the layout check with the lock drop.** Add
  `Riichi — feedback after a lock drop` to the span reading in
  `riichi-fit.spec.ts`, read after `document.getAnimations()` has finished.
  `npm run test:e2e`. Expected: PASS. A failure here is reported with its
  readings, not worked around.

- [ ] **11. Look at it.** On `npm run dev` at 393 × 660, drive one ride into a
  lock drop and watch the tile leave the rail.

- [ ] **12. Gates.** `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.

- [ ] **13. Commit.**
  ```bash
  git add src e2e
  git commit -m "feat(riichi): the lock's dropped tile leaves the rail, and feedback names the pot's fate" \
    -m "Task: T93" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU"
  ```

## Acceptance gate

- The tests above pass; the discard's departure tests pass unedited.
- The span reading passes with the lock-drop state at both viewports.
- All five gates are green, with clean output.
