---
reads:
  - docs/superpowers/specs/2026-11-23-riichi-prototype-design.md  # §7 game over, sharing; §7.1 copy
  - docs/superpowers/plans/2026-11-28-riichi-prototype.md  # global constraints
  - docs/tasks/T91-riichi-rules.md  # Interfaces
  - docs/spec/ui-i18n.md  # §1.15 share format
  - src/services/sharing.ts
  - src/components/GameOverScreen/GameOverScreen.tsx
  - src/gallery/states.tsx
---

# T94 — Game over, sharing and copy

```yaml
task_id: T94
title: Game over, sharing and copy
milestone: M9 — Riichi Prototype
priority: P1
estimate: S
wave: W4
depends_on: [T93]
parallel_safe: false
paths:
  - src/i18n/messages.ts
  - src/i18n/interpolate.ts
  - src/i18n/I18nContext.tsx
  - src/services/sharing.ts
  - src/services/sharing.test.ts
  - src/components/GameOverScreen/
  - src/app/App.test.tsx
  - src/gallery/states.tsx
  - e2e/viewport.spec.ts
```

## Why

Riichi's headline is points (#191, Allow). Today `getShareStats` reports any
non-Classic run as Endless and `shareHeading` gives any non-Endless run
Classic's heading, so a Riichi game over would show and share the wrong
numbers.

## Interfaces

**Consumes** (T91): `GameState.riichi`, `RIICHI_STAKE`, `getRiichiPot`,
`makeRiichiState`. (T92): `hud.points`, and the App driver
`earnStakeAndDeclareSamples()` / `earnStakeAndDeclareInOverflow`.

**Produces:**

```ts
// src/services/sharing.ts: ShareStats's union gains
| { mode: "riichi"; won: false; points: number; bestTsumo: number }
```

Copy keys, exact text in spec §7.1: `gameOver.bestTsumo`,
`share.riichiHeading` (`{points}`).

The share text, exactly (spec §7):

```text
ozterisk Riichi — Points: {points}
Rounds: {totalRounds}
Best tsumo: {bestTsumo}

Can you beat it?
{url}
```

and in Korean `ozterisk 리치 — 포인트: {points}`, `라운드: {totalRounds}`,
`최고 쯔모: {bestTsumo}`, then the existing Korean closing line and the url.
The heading and the Best tsumo label come from the dictionary; `Rounds` /
`라운드` is the label the existing body already uses.

Gallery entry, added to `gameOver`: id `riichi-game-over`, label
`Riichi — game over`, from
`makeRiichiState(makeGameOverState(makeEquation(7, 8)), { points: 14, bestTsumo: getRiichiPot(3) })`.
That is a best tsumo of a three-answer ride [at stake 1: 7].
`makeRiichiState` sets the mode; `makeGameOverState` alone is Endless.

## Steps

- [ ] **1. Failing tests.**
  - `sharing.test.ts`: `getShareStats` on a Riichi game over returns
    `{ mode: "riichi", won: false, points: 14, bestTsumo: 7, score, totalRounds, longestStreak }`.
    `formatShareText` gives the exact text above for en and ko, in a new
    Riichi `it.each` with one row per language. The Classic `it.each` stays
    untouched. A `@ts-expect-error` test: a Riichi `ShareStats` cannot be
    `won: true`.
  - `GameOverScreen.test.tsx`: with Riichi stats, the stats list reads, in
    order, Points 14 (primary), Rounds played, Longest streak, Best tsumo 7,
    with no Score; the title and reason are Endless's. The Endless and
    Classic tests pass unedited.
  - `App.test.tsx`, `Riichi` describe: drive with T92's
    `earnStakeAndDeclareInOverflow(user)`, ride, bank once, then miss out.
    Game over shows Points and Best tsumo, and Copy writes the Riichi share
    text to the clipboard dependency. The expected Points, Best tsumo,
    Rounds and share text are computed from `RIICHI_STAKE`, `getRiichiPot`
    and the scripted loop (the answers ridden, the rounds played), never
    written as literals.

- [ ] **2. Run them and record the failures.**
  `npx vitest run src/services src/components/GameOverScreen src/app --reporter=default`.
  Expected: FAIL, Riichi reported as Endless.

- [ ] **3. Copy.** The two keys, en and ko.

- [ ] **4. Sharing.** `getShareStats` and `shareHeading` branch on all three
  modes explicitly (a `switch` on `mode` with a `never` default), so a fourth
  mode cannot fall into another's branch. `formatShareText` builds Riichi's
  lines as above.

  `share.riichiHeading`'s `{points}` is filled outside React, so `interpolate`
  moves:
  - out of `I18nContext.tsx` into `src/i18n/interpolate.ts`, exported, and
    imported by both `I18nContext.tsx` and `sharing.ts`;
  - not exported from `I18nContext.tsx`, which fails
    `react-refresh/only-export-components`.

  No test targets `interpolate` directly. The component and share tests
  that go through it pass unedited.

- [ ] **5. Game over.** `GameOverScreen` renders Riichi's stats list when
  `stats.mode === "riichi"`.

- [ ] **6. Gallery.** The entry above. Bump `STATE_COUNT` from 35 to 36.

- [ ] **7. Run the tests.** `npx vitest run --reporter=default`. Expected:
  PASS, with no warning lines.

- [ ] **8. Gates.** `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.

- [ ] **9. Commit.**
  ```bash
  git add src e2e
  git commit -m "feat(riichi): Riichi's game over and share text lead with points" \
    -m "Task: T94" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU"
  ```

## Acceptance gate

- The tests above pass; Endless and Classic share text is byte-identical to
  before.
- All five gates are green, with clean output.
- The word "playtest" appears in no code or comment this task writes: T96
  greps for it.
