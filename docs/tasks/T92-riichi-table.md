---
reads:
  - docs/superpowers/specs/2026-11-23-riichi-prototype-design.md  # §7 screens, §7.1 copy, §8 testing
  - docs/superpowers/plans/2026-11-28-riichi-prototype.md  # global constraints, review focus
  - docs/tasks/T91-riichi-rules.md  # Interfaces
  - docs/spec/ui-i18n.md  # §1.12 screen order, discard scroll
  - src/components/GameScreen/GameScreen.tsx
  - src/components/GameHud/GameHud.tsx
  - src/components/TileInventory/TileInventory.tsx  # the discard scroll effect
  - src/components/TitleScreen/TitleScreen.tsx
  - src/hooks/useGameKeyboard.ts
  - src/i18n/messages.ts
  - src/gallery/states.tsx
  - e2e/viewport.spec.ts
---

# T92 — The table: title, HUD, strip, controls, keyboard, layout

```yaml
task_id: T92
title: "The table: title, HUD, strip, controls, keyboard, layout"
milestone: M9 — Riichi Prototype
priority: P1
estimate: L
wave: W2
depends_on: [T91]
parallel_safe: false
paths:
  - src/i18n/messages.ts
  - src/components/TitleScreen/
  - src/components/GameHud/
  - src/components/RiichiStrip/
  - src/components/GameScreen/
  - src/components/TileInventory/
  - src/hooks/useGameKeyboard.ts
  - src/app/App.test.tsx
  - src/gallery/states.tsx
  - src/gallery/states.test.tsx
  - e2e/viewport.spec.ts
  - e2e/riichi-fit.spec.ts
```

## Why

This makes Riichi playable end to end: pick it, see the bet on the table,
declare, ride and bank, by touch and by keyboard. The layout check lands
here, with the strip, so a strip that does not fit a phone is redesigned
before T93–T95 build on it (spec §9.1).

## Interfaces

**Consumes** (T91): `GameMode` with `"riichi"`, `GameState.riichi`,
`RiichiRide`, `DECLARE_RIICHI`, `CALL_TSUMO`, `RIICHI_STAKE`,
`RIICHI_RIDE_LIMIT`, `isEndlessRules`, `getRiichiGain`, `getRiichiPot`,
`canDeclareRiichi`, `canCallTsumo`, `makeRiichiState`.

**Produces:**

```ts
// src/components/RiichiStrip/RiichiStrip.tsx
export interface RiichiStripProps { ride: RiichiRide | null; }
export function RiichiStrip({ ride }: RiichiStripProps); // return type inferred, as every component's is

// src/components/GameHud/GameHud.tsx: GameHudProps gains
/** Riichi's headline. When given, it replaces Score and takes Round's primary emphasis. */
points?: number;

// src/components/TileInventory/TileInventory.tsx: TileInventoryProps gains
/** Scrolls the rack into view once each time this turns true, as a discard
 * does (§1.12). Riichi sets it while feedback offers a call. */
reveal?: boolean;
```

Copy keys, exact text in spec §7.1: `mode.riichi`, `mode.riichiHint`,
`howToPlay.riichi`, `howToPlay.keyboard` (the sentence appended in en and
ko), `hud.points`, `action.riichi` (`{stake}`), `action.tsumo` (`{amount}`),
and a new `riichi` section: `riichi.strip` (`{pot}`, `{next}`, `{limit}`),
`riichi.idle`, `riichi.pot` (`{pot}`, `{next}`). `{limit}` is filled with
`getRiichiPot(RIICHI_RIDE_LIMIT)`, the pot the ride banks itself at;
`{next}` with `getRiichiGain(answers + 1)`; `{amount}` with
`pot + RIICHI_STAKE`.

Gallery entry ids and labels (later tasks' layout readings use the labels):

| Group | id | label | State |
|---|---|---|---|
| answering | `riichi-answering` | `Riichi — answering, not declared` | Riichi answering, `points: RIICHI_STAKE + 1`, no ride |
| answering | `riichi-answering-ride` | `Riichi — answering in a ride` | `ride: { answers: L − 1, pot: getRiichiPot(L − 1) }` |
| feedback | `riichi-feedback-declare` | `Riichi — feedback, Riichi offered` | correct feedback, `points: RIICHI_STAKE`, no ride |
| feedback | `riichi-feedback-tsumo` | `Riichi — feedback, Tsumo offered` | correct feedback, `ride: { answers: L − 1, pot: getRiichiPot(L − 1) }` |
| overflow | `riichi-overflow-declare` | `Riichi — overflow, Riichi offered` | a reducer-built overflow, `points: RIICHI_STAKE` |

`L` is `RIICHI_RIDE_LIMIT`. The rides sit one answer short of the limit, so
the strip and the Tsumo button carry the widest numbers the stake allows
("pot 15 · next +16" and "bank 16" at stake 1; 45, 48 and 48 at stake 3),
and the layout check reads the worst case. Build each from `makeRiichiState`
over the existing builders, or with the real reducer as `submitCorrectly`
does, so the HUD agrees with the result. The two answering entries share
their hand and equation, so the strip is the only difference.

## Steps

- [ ] **1. Failing component tests.**
  - `RiichiStrip.test.tsx` (en), every number from the dials (stake 1's in
    brackets): with `ride: null`, one element with role `img` and name
    `"Riichi: not declared"`, and five slots reading
    `getRiichiGain(1..RIICHI_RIDE_LIMIT)` [1, 2, 4, 8, 16], none lit. With
    `{ answers: 2, pot: getRiichiPot(2) }`: name
    `` `Riichi: pot ${getRiichiPot(2)}, the next answer adds ${getRiichiGain(3)}, banks itself at ${getRiichiPot(RIICHI_RIDE_LIMIT)}` ``
    [pot 3, adds 4, at 31], the visible text
    `` `pot ${getRiichiPot(2)} · next +${getRiichiGain(3)}` ``, two lit slots,
    and the stick drawn. In ko, the name is `riichi.strip`'s Korean with the
    same numbers. No element in
    the strip has `aria-live` or a `status` role (the accessibility suite
    takes the first live region as the verdict).
  - `GameHud.test.tsx`: with `points={14}`, the entries are Round, Points 14
    and Streak, with no Score, and Points has the primary class. Without it,
    the existing tests pass unedited.
  - `TitleScreen.test.tsx`: three mode buttons in order Endless, Classic,
    Riichi; choosing Riichi and Start calls `onStart("riichi")`; More lists a
    Riichi topic after Classic whose text is `howToPlay.riichi` with every
    `{stake}` filled from `RIICHI_STAKE`. The test builds that expected
    string from the dial and asserts no `{stake}` is left in the topic.

- [ ] **2. Failing screen tests** in `GameScreen.test.tsx`, a
  `describe("Riichi")`, with `renderScreen` and `makeRiichiState`:
  - The strip renders between the CapacityMeter and the equation
    (`compareDocumentPosition`), in answering, feedback and overflow. The
    CapacityMeter renders in Riichi. Endless renders no strip.
  - Feedback with `canDeclareRiichi`: a `` `Riichi · stake ${RIICHI_STAKE}` ``
    button after Next Round; clicking it dispatches
    `{ type: "DECLARE_RIICHI" }`. With `canCallTsumo` and
    `ride: { answers: 2, pot: getRiichiPot(2) }`:
    `` `Tsumo · bank ${getRiichiPot(2) + RIICHI_STAKE}` `` [bank 4], dispatching
    `{ type: "CALL_TSUMO" }`. With neither (riding with no answers; points
    0): no secondary button, Next Round still there. (ActionButton draws
    labels in capitals with CSS; the accessible name keeps the copy's case.)
  - Overflow with `canDeclareRiichi`: the Riichi button after the
    instruction.
  - After a discard in Riichi (`discarded: true`, ride `{ answers: 0, pot: 0 }`):
    no Next Round, no Riichi or Tsumo, and the round still advances on its
    own once the rack settles (review focus 1, the screen half).
  - **The feedback scroll (review focus 4).** Spy on
    `Element.prototype.scrollIntoView`. Extend `renderScreen` to return
    `rerender`; that is a helper change, not an expectation edit.
    Rerendering from answering to a
    feedback that offers Riichi calls it once, with
    `{ block: "nearest", behavior: "instant" }`, on the rack. Rerendering
    that feedback after the declaration (no offer now) adds no call. A
    feedback with no offer, an Endless feedback, and a Riichi feedback after
    a discard make no call.
  - Keyboard: in feedback `d`, `D`, and `{ key: "ㅇ", code: "KeyD" }` each
    dispatch `DECLARE_RIICHI` when `canDeclareRiichi`, and nothing when not;
    `t`, `T`, `{ key: "ㅅ", code: "KeyT" }` dispatch `CALL_TSUMO` when
    `canCallTsumo`. In overflow, `d` declares. A repeated keydown
    (`repeat: true`) dispatches nothing. Enter in a Riichi feedback still
    calls `onNextRound`.
  - `TileInventory.test.tsx`: `reveal` false → true calls `scrollIntoView`
    once; staying true adds nothing; true → false → true calls it again.
    The discard test passes unedited.

- [ ] **3. A failing App test** in `App.test.tsx`, a `describe("Riichi")`,
  scripting the random sequence as the existing tests do (three samples per
  equation, one per Endless reward tile). Add one shared driver there,
  which T93–T95 reuse:
  - `earnStakeAndDeclareSamples()`: the random values for the start, for
    `RIICHI_STAKE` correct answers, each overflowing, and for the draw after
    the last discard, built in a loop over `RIICHI_STAKE`.
  - `earnStakeAndDeclareInOverflow(user, declare?)`: chooses Riichi and
    starts the run. It answers correctly until `Points` reaches
    `RIICHI_STAKE`, finishing each earlier overflow with a digit key and
    `finishDeparture()`. In the last overflow it
    runs `declare` (by default, clicking `` `Riichi · stake ${RIICHI_STAKE}` ``),
    finishes the discard with a digit key, and calls `finishDeparture()`, so
    it returns with a ride declared and the next equation on screen.

  The tests:
  - Choose Riichi, Start Run: the HUD shows `Points 0`.
  - The opening hand is full, so each correct answer outside a ride
    overflows and is discarded. Drive with
    `earnStakeAndDeclareInOverflow(user)`: the last overflow offers the
    Riichi button, pressing it leaves `Points 0`, and the round advances on
    its own after the discard.
  - Two correct answers in the ride, with Next Round between them:
    `Points 2`, and the second feedback offers
    `` `Tsumo · bank ${getRiichiPot(2) + RIICHI_STAKE}` ``. Press it:
    `Points` `2 + getRiichiPot(2) + RIICHI_STAKE` [6].
  - **Double presses (review focus 2).** Where Riichi is offered (the
    driver with `declare` pressing `D` twice), `Points` drops by exactly one
    stake. Where Tsumo is offered, `T`
    twice banks once, and a `D` after it in the same feedback changes
    nothing.

- [ ] **4. Run them and record the failures.**
  `npx vitest run src/components src/app --reporter=default`. Expected: FAIL,
  no `RiichiStrip` module, no Riichi mode button, no Points entry.

- [ ] **5. Copy.** Add the keys above to `en` and `ko` in `messages.ts`,
  exactly as spec §7.1 gives them. `howToPlay.riichi`'s "the fifth" /
  "다섯 번째" stays literal although it names `RIICHI_RIDE_LIMIT`: it is the
  spec's canonical copy.

- [ ] **6. Components.**
  - `TitleScreen`: `MODES` gains `"riichi"` third; `MORE_TOPICS` gains
    `"riichi"` after `"classic"`, rendered with `{ stake: RIICHI_STAKE }`.
    The other topics take no values, and without them `{stake}` renders
    literally.
  - `GameHud`: the `points` entry per the Interfaces block.
  - `RiichiStrip` with a CSS Module, inside the Tile House tokens. Role
    `img` with the localised name; five slots from
    `getRiichiGain(1..RIICHI_RIDE_LIMIT)`; the stick at the head while
    riding; lit slots for `ride.answers`; `riichi.pot` as visible text while
    riding. The same height riding or not, so declaring never moves the
    rack. Changes are CSS transitions only.
  - `GameScreen`:
    - `points={state.riichi?.points}` on the HUD;
    - the CapacityMeter when `isEndlessRules(state.mode)`;
    - `RiichiStrip` after the meter when `state.riichi` is set;
    - in Riichi, Next Round and the secondary call share one actions row,
      always present in Riichi feedback so Next Round does not move when
      the call comes and goes. Endless and Classic keep today's markup;
    - the overflow Riichi button after `OverflowControls`;
    - `reveal={state.phase === "feedback" && (canDeclareRiichi(state) || canCallTsumo(state))}`
      on `TileInventory`.
  - `TileInventory`: the existing scroll effect keys on
    `mode === "discard" || reveal === true`.
  - `useGameKeyboard`: `D` (`event.key` `d`/`D` or `event.code` `KeyD`) and
    `T` (`t`/`T` or `KeyT`) per the tests, skipping `event.repeat`.

- [ ] **7. Gallery.** The five entries in the table above.
  `OVERFLOW_ENTRY_REWARD_COUNTS` gains `riichi-overflow-declare`. Bump
  `STATE_COUNT` in `e2e/viewport.spec.ts` from 28 to 33.

- [ ] **8. Run the unit tests.** `npx vitest run --reporter=default`.
  Expected: PASS, with no warning lines.

- [ ] **9. The layout check**, `e2e/riichi-fit.spec.ts`, at `393 × 660` and
  `375 × 660`, in en and ko. Geometry only; no behaviour assertions.
  - **Answering, from `/`.** Ori ruled for M8 (2026-10-19) that a
    no-page-scroll reading comes from the app, because on a phone the
    gallery stacks its picker above the stage. Choose
    `/^(Riichi|리치)/`, press `START_LABEL`, wait for
    `document.getAnimations()` to finish, then read:
    `scrollHeight <= innerHeight`, and the bottom of
    `[class*="inventory"]` `<= innerHeight`. Also read one `[data-tile]`'s
    width, for the guard below.
  - **The strip does not change height when riding.** In the gallery, the
    strip's height in `Riichi — answering, not declared` equals its height
    in `Riichi — answering in a ride`, within 0.5 px. With the reading
    above, this covers answering in a ride.
  - **The feedback span.** In the gallery, for
    `Riichi — feedback, Riichi offered` and
    `Riichi — feedback, Tsumo offered`: the rack's bottom minus the actions
    row's top is `<= innerHeight`, so one jump brings Next Round, the call
    and the whole rack on screen (spec §8). This is a span, not a page
    scroll, so the stacked picker does not affect it.
  - **The overflow span, a reading only.** For
    `Riichi — overflow, Riichi offered`, read the rack's bottom minus the
    overflow controls' top and report it. It is not asserted.
  - **Guard:** in each gallery reading, the `[data-tile]` width equals the
    app's at the same viewport, so the gallery stage lays the rack out as
    the app does.
  - **The instrument can fail:** at `393 × 400`, the answering reading
    reports `scrollHeight > innerHeight`; at `393 × 200`, the span exceeds
    `innerHeight`. Report the measured span beside the `393 × 200` result:
    that check fails only if the span is over 200 px.
  - Select gallery states by their label, not by index.

- [ ] **10. Run the browser suite.** `npm run test:e2e`. Expected: PASS. If
  the answering or span reading fails, stop: the strip is redesigned before
  T93 (spec §9.1). Report the readings.

- [ ] **11. Look at it.** `npm run dev`; play one Riichi run at 393 × 660 in
  en and ko: declare, ride, bank, bust. Note anything the tests cannot see.

- [ ] **12. Gates.** `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.

- [ ] **13. Commit.**
  ```bash
  git add src e2e
  git commit -m "feat(riichi): the riichi strip, its calls and keys, and a phone layout check" \
    -m "Task: T92" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU"
  ```

## Acceptance gate

- The tests above pass; the Endless and Classic tests pass unedited.
- `riichi-fit.spec.ts` passes at both viewports in en and ko, and its
  instrument checks fail where they must.
- All five gates are green, with clean output.
- The word "playtest" appears in no code or comment this task writes: T96
  greps for it.
