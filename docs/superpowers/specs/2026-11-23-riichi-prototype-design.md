# Riichi prototype — design

Date: 2026-11-23
Status: approved by Ori, 2026-11-28
Tracking: #197 (milestone `M9 — Riichi Prototype`)
Research draft: `docs/research/game-modes/06-riichi/README.md` (cited below as "the draft")
Decision record: `docs/journal/journal-2026-11-23.md`, on `main` by #211
(#191's Allow, and the rulings in §2 here)
Supersedes: the draft's pot schedule, its uncapped pot and its "never shown"
playtest instrument. Amends nothing until the playtest passes; §9.3 lists the
amendments the merge then needs.

## 1. Purpose

Riichi is Endless plus one call between rounds: stake a point, lock the rack,
and ride a doubling pot until you bank it or miss. Endless's streak happens to
you; this one you declare, stake and bank. The skill is reading the rack: how
many of the times table's products the tiles you hold can still spell.

Ori ruled Allow on #191 (2026-11-23): a chosen, staked weighting may be a
mode's headline, so Riichi's headline is **points**, and `score` keeps its
§1.5 meaning. Ori is not convinced the mode will be fun, and said the draft's
bet "feels too small to notice". This design answers that with a doubling pot,
and adds a fun criterion to the kill test, so the playtest can say no.

This branch exists to run that playtest (§6.1). Success is a Vercel preview
that runs it, built to merge standard, so that a pass needs only §9.3, not a
rebuild.

Ori's prototype rule (journal 2026-10-19) governs it: own branch, draft PR
against `main`, no merge until the playtest passes and `docs/spec/**` is
amended, and a failed playtest closes the PR unmerged.

## 2. Approaches and rulings

**The bet's size.** Three ways to make the bet felt were weighed (2026-11-23):

1. **Double or nothing.** The pot adds 1, 2, 4, 8 … Riding one more answer
   breaks even at q = 0.50 at every pot size, so a good rack is worth riding.
   **Ori picked this.**
2. **The same bet ×3.** Stake 3, pots 3, 9, 18. Gains and losses triple
   exactly, but nobody can declare before their third correct answer, and
   Riichi is a first-half call.
3. **Same numbers, louder table.** Presentation only. Its visible pot is kept
   (§7, the strip); its new bank and bust motion is not.

**The stake, felt before the testers.** Each answer in a ride adds
`RIICHI_STAKE` × 2^(k−1), so the stake sets the whole bet's size and riding
breaks even at 0.50 at every stake. At stake 1 the pots are 1, 3, 7, 15, 31;
at stake 3 they are 3, 9, 21, 45, 93, which is option 2 stacked on option 1.
Stake 3 also passes the bar (§3.1): the median run's biggest tsumo goes from
3 to 9, but the bot declares about half as often at skill 0.95 and a third as
often at 0.85. **Ori ruled** (2026-11-23): build at stake 1, then before the
first tester Ori plays both stakes on two previews and picks one, and the
playtest runs on that pick (§6.1, §9.2).

**The ride limit.** Uncapped doubling missed the pre-registered bar (§3.1):
one tsumo reached 2,047 points, and rack reading did not beat always declaring
at skill 0.95. Limits of 3 to 6 answers all pass. **Ori picked 5** (top pot 31)
over 4 (15), where the limit rather than the player makes a quarter to over a
third of the banks, and 6 (63), which swings runs further.

**The lock.** **Ori kept it.** With it, declaring costs control of the rack as
well as a point, careless declaring loses points at skill 0.85, and at skill
0.95 choosing when to bank is worth about twice as much (1.4 points against
0.7; about the same at 0.85). Without it, always declaring captures most of
the gain (+5.4 of +6.5 at 0.95). The cost: runs about 5% shorter.

**The playtest instrument.** The kill test needs q at every call, and nobody
can compute q by eye. **Ori allowed** a preview-only **Copy playtest log**
button on game over, pressed by the observer (§6). The alternatives were a
console log (laptops only, so no phones) and photographing the rack at each
call. A server collecting it is ruled out by AGENTS.md.

**The feedback screen.** Riichi's calls are made in `feedback` and are about
the rack, and in feedback the rack sits mostly below the fold on a 660 px
phone. Measured on 75adbdb in headless Chromium at 393 × 660, English, one
Endless run: feedback after a miss is 709 px tall with the rack at 549–685;
after a correct answer, 767 px with the rack at 607–743. The strip adds about
45 px more (an estimate). **Ori picked** reusing the discard scroll in
feedback (§7) over leaving players to scroll by hand, which would let layout
pass for rack-blind calls in the kill test, and over redesigning the game
screen every mode shares, which needs its own design pass first.

**The pot and `product.md` §1.17.** §1.17 rules out "any weighting that
adapts to player skill or escalates over a run". **Ori ruled** the pot is not
such a curve: it grows only inside a ride the player declared, resets at every
bank and bust, and a run's twentieth ride pays what its first does. The deal
and the kind rate stay Endless's, and nothing adapts to skill. §1.17 gains one
sentence at merge (§9.3), as it did for Classic's descent.

**Proposed in session; Ori did not object:** no waits count; the fifth
answer banks immediately and counts as a tsumo; Endless only; `D` for the
control; a stake guard in `balance.test.ts`; the fun criterion. Each is
written into the sections below.

**Claude's calls, written in without a ruling:** `T` for Tsumo; the strip
always shown, dim when not riding; the lock as a rule, not a dial (§4.5); the
log's fields (§6); the log copying every run since the page loaded, not
only the last (§6); Tsumo's button showing pot + stake; no declaring in the
feedback that follows a discard (§3); the keyboard help naming `D` and `T`;
375 × 660 as the narrow layout gate (§8); the copy's numbers filled from the
dials, so a stake change touches no copy (§7.1); the stake-3 preview as a
throwaway branch (§9.2); a pressed call holding its place, focus moving to
Next Round or the rack without scrolling, and the held tsumo line, so no
press moves the page (§7). The Korean copy is a draft for Ori to judge (§7.1).

## 3. Rules

A delta against Endless:

- **Setup.** Endless exactly: capacity 10, the one-of-each deal, the 20% kind
  bias, digit tiles only. New state: points 0, best tsumo 0, no ride.
- **Plain point.** Every correct answer scores **+1 point** and +1 `score`, in
  a ride or not. It is never at risk.
- **Declare (riichi).** Between rounds, in `feedback`, or in `overflow` before
  the final mark: when not riding, with points ≥ `RIICHI_STAKE` and at least
  two tiles held, not in the feedback of a tsumo, and not in the feedback
  that follows a discard (the call was offered in `overflow`, and that
  feedback shows no panel and advances on its own). Pay `RIICHI_STAKE`
  (1 point, the stick). The next equation is not yet drawn, so the call is
  blind. Declaring in `overflow` does not change the discard in progress; the
  player still marks it.
- **Riding.** The k-th correct answer of the ride adds `RIICHI_STAKE` ×
  2^(k−1) to the pot, on top of the plain point: pots 1, 3, 7, 15, 31 at
  stake 1, and 3, 9, 21, 45, 93 at stake 3.
- **The lock.** A correct answer in a ride that overflows drops its newest
  arrival (the rail tile) in the same transition. There is no `overflow` phase
  and no player mark, and the round does not advance on its own: feedback
  waits for **Next Round** or **Tsumo**. Endless overflows by exactly one, so
  exactly one tile goes.
- **The limit.** The `RIICHI_RIDE_LIMIT`-th correct answer (the fifth) banks
  the pot in the same transition. It is a tsumo in every respect.
- **Tsumo (bank).** In `feedback`, riding with at least one answer: points +=
  pot + `RIICHI_STAKE` (the stick returns), best tsumo = max(best tsumo, pot),
  and the ride ends. No declaring again in the same feedback.
- **Bust.** A wrong answer in a ride loses the pot and the stick, and the ride
  ends. Tiles and streak follow Endless. Declaring again in that same feedback
  is allowed.
- **End.** As Endless. A run cannot end right after a correct answer, since
  net +1 leaves at least two tiles, and declaring needs two, which any next
  equation can be attempted with. So a pot or a stick is never stranded at
  game over: a run that ends in a ride ended on a bust.
- **Points** = correct answers + banked pots − lost sticks. A run that never
  declares has points equal to score.

### 3.1 The numbers behind the rules

All from `docs/research/game-modes/06-riichi/sims/riichi-sim.ts`, which steps
the real `gameReducer`, kind generator and reward generator. Run through
`docs/research/game-modes/_runner/run.mjs` on this branch at f36aea6.
The bot answers correctly with probability *skill* when it can build the
answer; each policy family's best is picked on seeds 1000+ (2,000 runs) and
confirmed on fresh seeds (10,000 paired runs). The old triangular path still
reproduces `confirm-10000.txt` byte for byte.

**The bar, pre-registered before the runs** (2026-11-23): a rack-reading bot
beats both never declaring and always declaring at skill 0.95 and 0.85, and
still declines at least a quarter of its chances.

Doubling, limit 5, lock on, confirmed on seeds 90000+
(`limit5-lock-fresh-10000.txt`):

| | Skill 0.95 | Skill 0.85 |
|---|---|---|
| Never declares: points per run | 10.2 | 7.9 |
| Rack-reading bot, gain over never | **+3.3 ± 0.3** | **+1.0 ± 0.2** |
| Its margin over always declaring | +1.3 ± 0.1 | +1.5 ± 0.1 |
| Share of its chances it declines | 0.60 | 0.78 |
| Rack-blind declaring at the same rate, against the bot | −1.9 ± 0.2 | −1.1 ± 0.2 |
| Choosing when to bank, against riding to bust or the limit | +1.4 ± 0.2 | +0.9 ± 0.1 |
| Share of banks the limit makes | 0.12 | 0.14 |
| Runs where one tsumo is at least half the points | 0.21 | 0.12 |
| Rounds per run (never declaring: 18.8 / 16.1) | 17.9 | 15.6 |

Rules a person can count do nearly as well. At skill 0.95, "declare with
seven different digits, and bank early only if fewer than six remain" gains
+2.5. At 0.85, "declare with eight, and bank at 15 or when fewer than seven
remain" gains +0.8. The draft's triangular pot, under the same bar, gained
+1.7 and +0.4 (`confirm-10000.txt`).

**What doubling does not change.** In the median run, the largest tsumo is
3 points under every schedule measured, the draft's included
(`tritail-10000.txt`). Doubling raises the tail: the 90th-percentile run's
largest tsumo goes from 10 to 31. The bot banks after one or two answers
because the locked rack decays; people may ride longer, and only the playtest
shows it. Stake 3, option 2 stacked on this design, is measured next; Ori
plays it before the testers (§2).

**Stake 3,** limit 5, lock on, the same seeds
(`limit5-lock-x3-fresh-10000.txt`, sim at 4516584):

| | Skill 0.95 | Skill 0.85 |
|---|---|---|
| Rack-reading bot, gain over never | +5.0 ± 0.5 | +1.0 ± 0.3 |
| Its margin over always declaring | +2.5 ± 0.2 | +2.5 ± 0.3 |
| Share of its chances it declines | 0.69 | 0.91 |
| Its declarations per run (stake 1: 4.3 / 2.4) | 2.4 | 0.8 |
| Share of rounds in a ride (stake 1: 0.45 / 0.30) | 0.24 | 0.10 |
| Largest tsumo per run, median / 90th percentile | 9 / 93 | 9 / 93 |
| Points' standard deviation (stake 1: 16.2 / 10.9) | 30.4 | 15.7 |

It passes the bar at both skills. Banked rides last about as long as at
stake 1 (one answer in about half of them at 0.95), so the same moments get
bigger, not longer. The cost is a rarer call: nobody can
declare before three points, and a bust costs three.

**Uncapped** (`double-10000.txt`): rack reading beats always declaring by
0.21 ± 0.92 at skill 0.95 (a miss), the points' standard deviation is 49
against never's 6.6, and the largest tsumo seen is 2,047. Without the lock it
reached 524,287.

## 4. State and reducer

### 4.1 Types

```ts
export type GameMode = "endless" | "classic" | "riichi";

export interface RiichiRide {
  /** Correct answers made in this ride. */
  answers: number;
  pot: number;
}

export interface RiichiState {
  points: number;
  bestTsumo: number;
  ride: RiichiRide | null;
}

// GameState gains one optional field, set exactly when mode is "riichi":
riichi?: RiichiState;

// RoundResult gains optional fields, set only in Riichi:
/** The pot this feedback banked, by Tsumo or by the limit. */
banked?: { pot: number; byLimit: boolean };
/** The pot a bust lost (0 when the ride had no answers yet). */
bust?: { pot: number };
/** The rail tile the lock dropped. */
lockedDiscard?: Tile;
```

Optional, like `RoundResult.discarded`, so every existing literal stays valid.
`banked` and `bust` live on `lastResult` because they belong to one feedback
and clear at `NEXT_ROUND`, which is also what forbids a declaration in the
feedback of a tsumo.

### 4.2 Actions

- **`DECLARE_RIICHI`**, no payload. Accepted when `canDeclareRiichi(state)`.
  Points −= stake; ride `{ answers: 0, pot: 0 }`. Phase unchanged.
- **`CALL_TSUMO`**, no payload. Accepted when `canCallTsumo(state)`. Banks as
  §3 says and sets `lastResult.banked` with `byLimit: false`. Phase unchanged.

Both are pure and need no randomness. `START_RUN` and `RESTART_RUN` set
`riichi` to `{ points: 0, bestTsumo: 0, ride: null }` in Riichi and leave it
unset otherwise.

### 4.3 Reducer

- **`SUBMIT_CORRECT`** in Riichi: points += 1. Riding: answers += 1, pot +=
  `getRiichiGain(answers)`. Then, riding and overflowing: the newest arrival is
  removed and kept as `lastResult.lockedDiscard`, and the phase is `feedback`,
  never `overflow`. Then, at `RIICHI_RIDE_LIMIT` answers: bank, with
  `byLimit: true`.
- **`SUBMIT_INCORRECT`** in a ride: the ride ends and `lastResult.bust` records
  its pot.
- **`NEXT_ROUND`** is unchanged; `lastResult` clearing clears `banked`.
- **`TOGGLE_DISCARD`** is unchanged: the lock never enters `overflow`.
- Outside Riichi nothing changes, and the Endless and Classic suites stay
  green untouched.

### 4.4 Selectors

- **`getCapacity`** gains an explicit `"riichi"` case returning
  `INVENTORY_CAPACITY`. Without it Riichi falls through to Classic's twenty and
  its descent.
- **`getRiichiGain(k)`**: `RIICHI_STAKE` × 2^(k−1), what the k-th answer of
  a ride adds.
- **`canDeclareRiichi(state)`**: §3's declare condition. The button, the key
  and the reducer all ask it.
- **`canCallTsumo(state)`**: Riichi, `feedback`, riding, answers ≥ 1.

### 4.5 Dials

Added to `src/game/balance.ts`, each with its economy effect documented there:

| Dial | Value | Effect |
|---|---|---|
| `RIICHI_STAKE` | 1 | The stick and the bet's size: each answer in a ride adds stake × 2^(k−1), so pot + stake equals the next answer's gain at every stake, and riding breaks even at q = 0.50 at every ride length. Stake 3 triples every pot and makes the call rarer (§3.1); Ori picks between 1 and 3 before the first tester (§6.1). |
| `RIICHI_RIDE_LIMIT` | 5 | Answers before a ride banks itself; the top pot is (2^limit − 1) × stake, 31 at stake 1. At 4 the limit makes a quarter to over a third of the banks; 6 widens the swing; none is a lottery (§3.1). |

The lock is a rule, not a dial (Ori kept it; two code paths for one ruling is
not needed). `balance.test.ts` gains the guard the draft asked for: for every
ride length from 1 to `RIICHI_RIDE_LIMIT − 1`, pot + `RIICHI_STAKE` equals
`getRiichiGain` of the next answer, so the break-even stays at 0.50. Because
the gain is built from the stake, the guard holds at 3 as at 1, and a test
computes it at both.

### 4.6 App

- **`handleStart` / `handleRestart`**: unchanged, since Riichi deals as Endless
  and `getCapacity` answers 10.
- **`handleSubmit`**: unchanged. `generateRewardTiles` draws no faces outside
  Classic, and the reducer already refuses them.
- **Declare and Tsumo** dispatch from `GameScreen` and the keyboard hook, as
  Clear does.

## 5. Not in scope

A waits count, or any readout of the rack's reach: the kill test asks whether
people read the rack unaided, and a count of what the rack can spell sits
close to the constructibility detection `product.md` §1.17 rules out. Riichi in Classic: its generous opening would push the
call even earlier. A pot cap other than the limit, a stake the player
chooses, a theatrical
bank or bust moment, new motion of any kind, telemetry beyond §6's log, and
undoing a declaration.

## 6. The playtest log

Ori allowed this exception on the preview only (2026-11-23). It is an
exception to `product.md` §1.17, which puts analytics and telemetry out of
scope, and to M8's "the observer records by hand". It ships on this branch and
leaves before merge, as M8's fixed playtest set did, so the merged mode
carries none of it.

- **Where it lives.** A `usePlaytestLog` hook in App. Not in the reducer, so
  removing it touches no game rule.
- **What it records.** One record per between-rounds moment, written when the
  next equation is drawn (including the draw that ends the run):
  - `run` (the page load's run count, from 1), `round`;
  - `rack`, the final rack's digits as one sorted string, such as
    `"0123567899"`;
  - `points`, and the ride's `answers` and `pot`, or null;
  - `event`: `correct`, `miss`, `bust`, `limit` or `tsumo`;
  - `choice`: `declare` (a ride with no answers yet), `ride` (riding with
    answers), `tsumo`, `pass` (could declare and did not) or `none` (could not
    declare). A declaration made in `overflow` is recorded here too, once the
    discard has made the rack final, which is the rack the call was about.
- **Copying it.** A **Copy playtest log** button on game over copies every
  Riichi run since the page loaded, as JSON lines in run and round order,
  through the existing `copyResult`. Each copy contains the one before it, so
  a tester who starts the next run before the observer copies loses nothing.
  Nothing about q appears on screen. Nothing is stored or sent.
- **Scoring it.** `docs/research/game-modes/06-riichi/sims/score-playtest.ts`
  reads the pasted logs, one file per page session, computes q from each rack
  with the sim's coverage code, and prints §6.1's numbers. A tester is the
  file name up to its first dot, so `alice.jsonl` and `alice.2.jsonl` are one
  tester, read in the order given. It refuses a file that holds the same line
  twice, which is what appending a copy instead of replacing the last one
  produces; one page session never repeats a line, since each carries its own
  run and round. A choice is the one made in that round's feedback, so a call
  in the feedback of the second bust counts as after it. It is checked against a synthetic log with
  known answers before the first tester.
- **Removal.** The final task deletes the hook, the button, its copy keys and
  their tests. A green full suite afterwards shows nothing else depended on
  them. The scoring script stays in the research folder.

### 6.1 Protocol

Fixed before the first tester, so the result cannot move the bar.

- **The stake, first** (Ori's ruling, §2). Before any tester, Ori plays a few
  runs on two previews: the branch head at stake 1, and a throwaway branch
  whose one commit sets `RIICHI_STAKE` to 3 (§9.2). Ori picks one, and every
  tester plays that stake.
- **Testers.** Six to eight, watched by an observer, on the preview. Before
  the first run the observer opens **More** on the title screen with each
  tester, so Riichi's rule is read, not folded away.
- **Runs.** Three Riichi runs each. At each game over the observer presses
  **Copy playtest log** and saves it as the tester's file, replacing the
  previous copy. A page reload clears the log and loses the run in progress;
  the copies after it go in a second file for the same tester,
  `<tester>.2.jsonl`, never joined to the first: runs restart at 1 and the
  opening hand is fixed, so a joined file can repeat a line legitimately.
- **The fourth run.** After the third game over the observer says the three
  runs are done, suggests nothing, and waits a minute. A run started in that
  minute is a fourth run unprompted.
- **The debrief**, after that minute, two questions in this order, asked of
  every tester: "When you called riichi, what made you call?", then "What
  would have made you want another run?" The second does not name the bet, so
  it does not plant the answer. The observer writes both answers down.
- **Drop the mode if any of these holds:**
  1. **Rack-blind calls.** Pooled over every tester, mean q at `declare` is
     within 0.05 of mean q at `pass`.
  2. **Busts end the call.** Of the testers with at least two busts, most never
     declare again after their second.
  3. **No reason.** Most testers cannot name anything about their rack (how
     many digits, which digits, duplicates) as why they called.
  4. **Not fun.** Fewer than half start a fourth run unprompted.
- **When the fun check fails** (Ori's ruling). Riichi still fails. If most of
  the testers who stopped at three runs name the stakes as too small to
  matter, the result entry says so and names stake 3 (or, if stake 3 was
  played, a larger one) as the candidate. Trying it is a new decision for
  Ori, not an automatic second playtest.
- **For reading, not judging:** mean answers per banked ride, and how often
  testers bank against the bot's choice, which says whether people ride longer
  than the bot does and whether a bigger pot would be seen.
- **The result** goes to `main` in its own journal PR (§9.2).

## 7. Screens and copy

- **Title.** `MODES` gains `"riichi"`, third. `MORE_TOPICS` gains `"riichi"`,
  after `"classic"`.
- **HUD.** Round, **Points** and Streak; Points takes the primary emphasis,
  and Score is not shown (it is still kept). `CapacityMeter` shows as in
  Endless; `GameScreen`'s Endless check becomes "Endless rules", so Riichi
  passes it.
- **The riichi strip.** A `RiichiStrip` between the HUD rows and the equation,
  rendered on every Riichi screen so declaring never shifts the rack:
  - five slots reading the five gains (1, 2, 4, 8, 16 at stake 1, from
    `getRiichiGain`), dim when not riding, so the schedule is always on the
    table;
  - declaring places the stick at the strip's head; each correct answer lights
    the next slot, shown as +1, +2 …; the strip states "pot 7 · next +8";
  - a bank or a bust returns it to dim. All of it is CSS transitions, the
    functional state changes AGENTS.md already allows. No keyframe is added.
  - Its accessible name says the state in words: "Riichi: pot 7, the next
    answer adds 8, banks itself at 31", or "Riichi: not declared".
- **Feedback controls.** **Next Round** stays the primary action. Beside it, as
  a secondary button: **Riichi · stake 1** when `canDeclareRiichi`, or
  **Tsumo · bank 8** when `canCallTsumo` (pot + stake). Neither is rendered
  when it cannot be pressed. A call just pressed keeps its place, hidden and
  out of the accessibility tree and the tab order, so **Next Round** does not
  move; focus that was on it moves to **Next Round**. After a lock drop the
  round still waits for Next Round or Tsumo.
- **The feedback scroll** (Ori's ruling, §2). In Riichi, when feedback opens
  with Riichi or Tsumo offered, the rack scrolls into view once, with the
  discard scroll's call (`scrollIntoView({ block: "nearest", behavior:
  "instant" })`, `ui-i18n.md` §1.12). The controls sit directly above the
  rack, so they come with it. If the rack is already in view it does nothing.
  The HUD and the strip may leave the top of the screen; the Tsumo button
  states the amount, so nothing the call needs leaves with them. When the next
  round draws, the page should return to the top by itself, since a page no
  taller than the viewport cannot stay scrolled; that holds only if §8's
  answering gate passes, and it is unmeasured.
- **Overflow controls.** The discard instruction, plus **Riichi · stake 1**
  when `canDeclareRiichi`. In a ride there is no `overflow` phase. A pressed
  Riichi keeps its place the same way, so neither the page nor the rack moves
  between the press and the discard, the one tap that cannot be undone. Focus
  that was on it moves to the rack, which `Enter` and `Space` cannot activate,
  so a second `Enter` cannot discard a tile nobody chose. No focus move
  scrolls the page.
- **The locked drop.** The rack draws `lastResult.lockedDiscard` arriving on
  the rail and leaving by the shipped `8c` exit (`oz-slide-off`). The rail
  then stays, empty and one tile high, until the round changes, so the
  waiting buttons do not move when the tile leaves. The feedback
  panel's reward count counts every tile that arrived, the dropped one
  included, and a line says the rack is locked.
- **Feedback lines** in the existing live region: the bust, the bank and the
  limit lines in §7.1, after the verdict. While Tsumo is offered, the panel
  holds one empty line where the tsumo line will appear, so pressing Tsumo
  moves nothing below it.
- **Game over.** "Game Over" and the existing reason. Stats: **Points**
  (primary), Rounds played, Longest streak, **Best tsumo**. `GameOverScreen`
  and `shareHeading` branch on `stats.mode`, as `getCapacity` does, so Riichi
  never falls into Classic's win branch.
- **Sharing.** `ShareStats` gains `{ mode: "riichi"; won: false; points:
  number; bestTsumo: number }`:

  ```text
  ozterisk Riichi — Points: 14
  Rounds: 18
  Best tsumo: 7

  Can you beat it?
  https://…
  ```

  Nothing is encoded in the URL, and nothing claims to be verified (§1.15).
- **Keyboard.** `D` declares and `T` calls tsumo, each where its button would
  be pressable (`feedback`, and `overflow` for `D`), accepted by value or by
  physical position (`KeyD`, `KeyT`) as `R` is. Not `R` for riichi: a stray
  `R` after a run-ending miss restarts the run and destroys the result screen
  (§1.11). Two keys rather than one that changes meaning, so a double press
  cannot declare and then bank. `Enter` in feedback is still Next Round, which
  in a ride means ride on. The How to play keyboard line names `D` and `T`
  (§7.1).
- **Gallery.** Riichi states: answering in a ride; feedback with Tsumo
  offered; feedback after a lock drop; feedback after a bust; overflow with
  Riichi offered; game over. The layout check reads them.

### 7.1 Copy

The names are the draft's. The Korean is a draft for Ori to judge. Every
number that depends on a dial is a placeholder filled from the dial, so
setting `RIICHI_STAKE` to 3 changes no copy. English never needs a plural:
the copy says "stake {stake}", not "{stake} points".

| Key | English | Korean |
|---|---|---|
| `mode.riichi` | Riichi | 리치 |
| `mode.riichiHint` | Stake points, ride the pot | 포인트 걸고 판돈 키우기 |
| `howToPlay.riichi` | Riichi plays like Endless, scored in points: every correct answer scores 1. Between rounds you may declare riichi: you stake {stake} of your points, and your rack locks, so an overflow drops the newest tile for you. While you ride, the first correct answer adds {stake} to the pot and each one after adds twice the last, and the fifth banks it. Tsumo banks the pot and returns your stake. A wrong answer loses both. | 리치는 엔드리스와 같지만 포인트로 셉니다. 정답마다 1포인트입니다. 라운드 사이에 리치를 선언할 수 있습니다. {stake}포인트를 걸면 타일판이 잠겨, 넘친 타일은 가장 새 타일이 자동으로 버려집니다. 리치 중 첫 정답은 판돈에 {stake}을 더하고, 이후 정답은 직전의 두 배를 더하며, 다섯 번째 정답에서 판돈을 받습니다. 쯔모를 누르면 판돈과 건 포인트를 받고, 오답이면 둘 다 잃습니다. |
| `howToPlay.keyboard` | The current line, then: In Riichi, D declares and T calls tsumo. | 현재 문장 뒤에: 리치에서는 D로 선언하고 T로 쯔모합니다. |
| `hud.points` | Points | 포인트 |
| `action.riichi` | Riichi · stake {stake} | 리치 · {stake}포인트 걸기 |
| `action.tsumo` | Tsumo · bank {amount} | 쯔모 · {amount} 받기 |
| `riichi.strip` | Riichi: pot {pot}, the next answer adds {next}, banks itself at {limit} | 리치: 판돈 {pot}, 다음 정답 +{next}, {limit}에서 자동 정산 |
| `riichi.idle` | Riichi: not declared | 리치: 선언 전 |
| `riichi.pot` | pot {pot} · next +{next} | 판돈 {pot} · 다음 +{next} |
| `result.bust` | Bust: the pot of {pot} and your stick are lost. | 실패: 판돈 {pot}포인트와 건 포인트를 잃었습니다. |
| `result.bustEmpty` | Bust: your stick is lost. | 실패: 건 포인트를 잃었습니다. |
| `result.tsumo` | Tsumo: banked {amount}. | 쯔모: {amount}포인트를 받았습니다. |
| `result.limit` | The pot is full: banked {amount}. | 판돈이 가득 찼습니다: {amount}포인트를 받았습니다. |
| `result.locked` | Rack locked: the newest tile, {digit}, slid off. | 타일판 잠김: 가장 새 타일({digit})이 버려졌습니다. |
| `gameOver.bestTsumo` | Best tsumo | 최고 쯔모 |
| `share.riichiHeading` | ozterisk Riichi — Points: {points} | ozterisk 리치 — 포인트: {points} |
| `playtest.copyLog` | Copy playtest log | 플레이테스트 기록 복사 |

The share lines reuse `Rounds` and add `Best tsumo: {bestTsumo}` / `최고 쯔모:
{bestTsumo}`, built from the dictionary as Classic's heading is.
`playtest.copyLog` leaves with the log.

## 8. Testing

Test-first throughout. Record each test's expected failure before the code.

- **Selectors and dials:** `getCapacity("riichi", n)` is 10 for every n;
  `getRiichiGain` gives 1, 2, 4, 8, 16 at stake 1 and 3, 6, 12, 24, 48 at
  stake 3, with the break-even guard computed at both; `canDeclareRiichi` and `canCallTsumo`
  at each edge (points 0, one tile, riding, the feedback of a tsumo, the
  feedback after a discard); the `balance.test.ts` break-even guard.
- **Reducer:** declare in `feedback` and in `overflow`; refusals for each
  failed condition; the plain point in and out of a ride; the pot at 1, 3, 7,
  15; the fifth answer banking 31 + 1 with `byLimit`; Tsumo banking and
  setting best tsumo; a bust at pot 0 and at pot 7; a locked overflow dropping
  exactly the rail tile, entering `feedback` and not advancing; a run that
  never declares ending with points equal to score; the never-stranded edge.
  The Endless and Classic suites stay green untouched.
- **Sim cross-check:** a scripted ride replayed on the reducer matches the
  research sim's accounting for the same tiles and choices. This is a one-off
  script run recorded in the PR, not a suite test.
- **App integration** (RTL): declare, ride two answers, tsumo, and see points
  rise by pot + 1; a bust; a lock drop that waits for Next Round; `D` and `T`,
  including under a Korean IME (`event.code`); the Riichi share text in en and
  ko; the title's three modes; the playtest log's records for a scripted run;
  the strip, the buttons and the How to play text reading their numbers from
  the dials, so no literal 1 or 31 is left to go stale at stake 3.
- **The feedback scroll** (RTL, as the discard scroll's test does): called
  once, instant and nearest, on the rack, when feedback opens with Riichi or
  Tsumo offered; not called when neither is, nor outside Riichi.
- **Browser suite** (Playwright; geometry only, as `product.md` §1.17
  permits), at 393 × 660 and 375 × 660:
  - Riichi's answering state, riding and not: the HUD, strip, meter,
    equation, slots, actions and rack fit without page scroll.
  - Riichi's feedback with Riichi offered, with Tsumo offered, and after a
    lock drop: from the top of the controls to the bottom of the rack fits the
    viewport's height, so the scroll's one jump brings Next Round, the offered
    button and the whole rack on screen. The suite measures that span; that
    the jump happens is the RTL test's. The whole feedback page fitting is not
    the gate: Endless feedback already measures 709–767 px tall (§2).
  - The title with three modes does not overflow.
  - T92 runs this on the states it adds; T93 reruns it with the lock-drop
    state.
- **Manual:** one Riichi run on Ori's iPhone 13 mini in en and ko. Then the
  playtest.

## 9. Milestone and merge gate

### 9.1 Tasks

`M9 — Riichi Prototype`, one branch (`feat/M9-riichi-prototype`), one PR, one
commit per task (AGENTS.md §4.4):

| Task | Outcome |
|---|---|
| T91 | Types, dials, selectors and reducer for Riichi; the break-even guard |
| T92 | Riichi on the title, the HUD, `RiichiStrip`, the feedback and overflow controls, the feedback scroll, the keyboard, the gallery states and the layout check |
| T93 | The locked drop on the rack, and the feedback lines |
| T94 | Game over, sharing and copy |
| T95 | The playtest log, its button and the scoring script |
| T96 | After a pass only: strip the log and amend the spec (§9.3) |

The layout check lands with the strip, not after it: if the strip and the
meter do not fit 393 × 660, the strip is redesigned before anything is built
on top of it.

### 9.2 Flow

1. This spec, the research runs it cites and M9's row in `roadmap.md` are the
   branch's first commits.
2. The draft PR opens early, so Vercel builds a preview to playtest on.
3. #191's Allow and the rulings in §2 go to `main` first, in their own
   journal PR. After Ori merges it, #191 gets a comment and closes, and
   #197's `blocked` label comes off. T91 starts after that.
4. **Before the first tester,** once T95 is in: a throwaway branch,
   `play/M9-stake-3`, takes one `tune(balance):` commit setting
   `RIICHI_STAKE` to 3 and is pushed for its own preview. Ori plays both
   previews and picks. If Ori picks 3, that commit is cherry-picked onto the
   M9 branch as its own tuning commit. Either way the throwaway branch is
   deleted, and the playtest runs on the M9 branch's preview.
5. The playtest result goes to `main` later, in its own journal PR.
6. **Pass:** T96 lands, and the PR is marked ready.
7. **Fail:** the PR closes unmerged. The result's journal PR also records that
   M9's row never reached `main`, since it rode on this branch.

### 9.3 Amendments a merge needs

- `product.md`: §1.1 (three modes), §1.3 (Riichi's opening state), §1.5 (the
  points headline, and a §1.5b for Riichi points), §1.6 (the bust), §1.7 (the
  locked overflow), §1.9 (points, best tsumo, the ride), §1.10 (the HUD, the
  strip, the controls, game over, the title), §1.11 (`D` and `T`), §1.17 (one
  sentence: Riichi's pot is not a difficulty curve, for §2's reasons, beside
  the sentence on Classic's descent).
- `ui-i18n.md`: §1.12 (the strip in the screen order, the feedback scroll
  beside the discard scroll, and the held places and focus moves that keep a
  press from moving the page), §1.14 (copy, including the keyboard line), §1.15
  (the Riichi share format).
- `docs/plan/traceability.md`: the new requirements and their evidence.

## 10. Risks

- **People cannot read the rack.** The draft's biggest risk, and the playtest
  exists to find it. Rack-blind declaring at the bot's rate keeps under half
  of reading's gain at skill 0.95 and loses points at 0.85.
- **The bet still feels small.** At stake 1 the median run's biggest tsumo is
  3 under doubling too (§3.1). Ori playing both stakes before the testers is
  the first guard, the fun criterion the second, and the debrief's second
  question says whether a failure was the bet's (§6.1).
- **Stake 3 makes the call rare.** If Ori picks it, the bot declares under
  once a run at skill 0.85, so the kill test pools fewer declarations and its
  rack-blind comparison gets noisier. People may declare more readily than
  the bot; only the playtest shows it.
- **One ride decides a run** in about one run in five at skill 0.95. That may
  read as luck rather than skill; the debrief should hear it if so.
- **The phone layout.** The strip adds a row above an already full Endless
  screen, and in feedback the rack is already mostly below the fold (§2). The
  feedback scroll answers that at a cost: the page jumps at most feedbacks,
  the HUD and the strip leave the top while the player decides, and whether
  the next round returns to the top is unmeasured with the strip. Where the
  feedback panel's verdict and bank or bust line land after the jump is
  unmeasured too. T92's check is the gate, and T93 reruns it.
- **The locked drop on the rack.** `TileInventory` plays exits only after an
  `overflow` phase today. Drawing a tile that arrives and leaves in one
  transition is new rack work, and it must reuse `8c` rather than add motion.
- **Sim drift.** The numbers in §3.1 are the bot's against the live
  `src/game` at f36aea6. If T91 changes anything the sim imports, rerun
  `limit 10000 90000 lock 5` and compare.

## 11. Left to the builder

- The strip's exact drawing within the Tile House tokens, and whether the
  stick is a glyph or a drawn bar.
- How `RiichiStrip` and the existing meter share the row, if they can.
- Where the feedback scroll's trigger lives. `TileInventory` already holds
  the discard scroll's effect and the rack's ref.
- The JSON field order and the scoring script's output format.
- Whether `isEndlessRules(mode)` is a selector or an inline check, so long as
  every `"endless"` test in `src` that should cover Riichi does.
