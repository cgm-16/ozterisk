# Riichi Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> `superpowers:subagent-driven-development` (recommended) or
> `superpowers:executing-plans` to implement this plan task-by-task.
> Task steps live in `docs/tasks/T91..T96.md` and use checkbox (`- [ ]`)
> syntax for tracking.

**Goal:** A third mode, Riichi: Endless plus a staked call between rounds
whose pot doubles until it is banked or lost, playable on a Vercel preview
with a copyable playtest log, so the kill playtest can run.

**Architecture:** Riichi is a third `GameMode` in the existing `gameReducer`
(spec §4). Its state is one optional `GameState.riichi`, set only in Riichi, so
Endless and Classic states and their tests are untouched. Two new actions,
`DECLARE_RIICHI` and `CALL_TSUMO`, carry no payload and draw no randomness.
Selectors decide when each is allowed; the button, the key and the reducer
all ask them. The playtest log is a pure record builder plus a hook in App,
outside the reducer, so T96 can delete it without touching a rule.

**Tech Stack:** Vite, React `useReducer`, TypeScript, CSS Modules, Vitest +
React Testing Library, Playwright (geometry only). No new dependencies.

**Spec:** [`2026-11-23-riichi-prototype-design.md`](../specs/2026-11-23-riichi-prototype-design.md)
**Research draft:** [`06-riichi/README.md`](../../research/game-modes/06-riichi/README.md)
**Decision record:** `docs/journal/journal-2026-11-23.md`
**Milestone:** `M9 — Riichi Prototype` · **Tracking issue:** #197 · **Branch:** `feat/M9-riichi-prototype` · **PR:** #212 (draft)

## Global Constraints

Every task inherits these.

- **No new dependencies**, runtime or dev.
- **The reducer stays pure.** No `Math.random()`, `crypto.randomUUID()`,
  browser or storage API in `src/game/`.
- **No new motion.** CSS transitions for the strip's state changes; the
  locked drop reuses `8c` (`oz-slide-off`). No `@keyframes` is added.
- **Bilingual.** Every new string has `en` and `ko` entries in
  `src/i18n/messages.ts`, with the exact copy in spec §7.1. Every number that
  depends on a dial is a placeholder filled from the dial; no literal `1`,
  `31` or `16` appears in copy or in a component.
- **Dials.** Add `RIICHI_STAKE = 1` and `RIICHI_RIDE_LIMIT = 5` to
  `balance.ts` with their economy effect (spec §4.5). Change no existing
  dial's value (AGENTS.md §4.5).
- **Tests are written against the dials.** At the shipped stake, states and
  expectations come from `RIICHI_STAKE`, `getRiichiGain` and `getRiichiPot`;
  a literal pot or stake appears only where a test passes the stake
  explicitly (T91's stake-1 and stake-3 cases). App scripts earn
  `RIICHI_STAKE` points before they declare, and gallery pots come from
  `getRiichiPot`. So the stake-3 preview runs every gate unchanged.
- **Endless and Classic are untouched.** Their existing tests stay green with
  no edit to an expectation. A needed edit means semantics changed: stop and
  report.
- **Browser suite asserts geometry only** (`product.md` §1.17).
- **Gates per task:** `npm run lint`, `npm run typecheck`, `npm test`,
  `npm run build`, all green, with clean output under
  `npx vitest run --reporter=default`; `npm run test:e2e` from T92 on.
  Node 24 via fnm: `eval "$(fnm env --shell bash)" && fnm use 24`.
- **Commits.** One Conventional Commit per task on
  `feat/M9-riichi-prototype`, body `Task: T##`, and the trailers
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU`.
  Fixups before push are squashed into their task's commit. No `git stash`.
- **Nothing merges** until the playtest passes and T96 has amended
  `docs/spec/**` (journal 2026-10-19).

## Review Focus

Failure modes the spec implies that its listed tests do not reach. Each has
its test in the owning task.

1. **Declaring in overflow, then finishing the discard.** The round advances
   on its own with the ride intact (no answers yet) and no button in that
   feedback. A stale check would offer Riichi again, or the auto-advance
   would stall. Pinned in T91 (reducer) and T92 (screen).
2. **A double key press.** `D D` must declare once; `T T` must bank once;
   `T` then `D` in the same feedback must not re-declare. Pinned in T92.
3. **The fifth answer overflows.** The lock drop and the limit bank happen in
   one transition: the rail tile goes, the pot banks, Tsumo is not offered,
   and the panel shows both the limit and the locked line. Pinned in T91
   (reducer) and T93 (panel and rack).
4. **The page jumps twice in one feedback.** The feedback scroll fires once
   when feedback opens with an offer, and not again after Riichi or Tsumo is
   pressed. Pinned in T92.
5. **StrictMode records a draw twice.** Dev renders under `<StrictMode>`; a
   log that appends per call could double a record. Records are keyed by run
   and round. Pinned in T95 (a scripted run under StrictMode yields one
   record per draw).

## Before T91 (orchestrator)

- Commit this plan and the task files on the branch (`docs(plan):`).
- Open issues T91–T96 per `docs/plan/github.md` §4.3 as M8's #199–#204 were:
  title `T## — <title>`, milestone `M9 — Riichi Prototype`, the yaml block,
  then the absolute branch links to the task file and this plan, and
  `Tracking: #197`. T96 also carries `blocked`.
- Add the six to #197's task list, and a `Closes #N` line per task issue to
  #212's body.

## Tasks

| Task | Title | Depends on | Parallel-safe |
|---|---|---|---|
| [T91](../../tasks/T91-riichi-rules.md) | Riichi rules in the reducer | — | no |
| [T92](../../tasks/T92-riichi-table.md) | The table: title, HUD, strip, controls, keyboard, layout | T91 | no |
| [T93](../../tasks/T93-riichi-lock-and-lines.md) | The locked drop on the rack, and the feedback lines | T92 | no |
| [T94](../../tasks/T94-riichi-game-over.md) | Game over, sharing and copy | T93 | no |
| [T95](../../tasks/T95-riichi-playtest-log.md) | The playtest log, its button and the scoring script | T94 | no |
| [T96](../../tasks/T96-riichi-merge-gate.md) | After a pass: strip the log, amend the spec | T95, playtest pass | no |

Strictly serial: T92–T95 all edit `messages.ts`, `GameScreen.tsx` or
`states.tsx`.

## After T95: the stake, then the playtest

Spec §6.1 and §9.2 step 4, run by the orchestrator, not a task:

1. Push the branch; #212's preview is stake 1.
2. Cut `play/M9-stake-3` from the branch head. Its one commit,
   `tune(balance): stake 3 for Ori's comparison`, sets `RIICHI_STAKE = 3` and
   nothing else. Run all five gates there before pushing; they must pass.
   A failure is a test that hard-codes stake 1: fix it on the M9 branch
   first. Then push it for its own preview.
3. Ori plays both previews and picks. If 3, cherry-pick that commit onto
   `feat/M9-riichi-prototype`. Delete `play/M9-stake-3` locally and on GitHub
   either way.
4. The playtest runs on #212's preview, per spec §6.1.

## Whole-build verification

Beyond the per-task gates:

- **The sim still reproduces** (T91). With T91's reducer in place,
  `limit 10000 90000 lock 5` through the runner matches
  `limit5-lock-fresh-10000.txt` byte for byte.
- **The cross-check agrees and can fail** (T91). The sim's traced runs,
  replayed on the reducer, match its points at every round; one perturbed
  value in a trace is reported as a mismatch. Recorded in #212's body.
- **The scoring script is seen right** (T95). Its output on the synthetic log
  matches the expected file, and a changed rack in the log changes it.
- **Phone check** (Ori, manual, spec §8). One Riichi run on the iPhone 13 mini
  in en and ko on the preview: the strip, the feedback scroll and the locked
  drop.
- **The preview opens without a login** on a tester's phone.

## On a pass

T96 strips the log, amends `docs/spec/**` (spec §9.3) and
`docs/plan/traceability.md`, and #212 is marked ready. On a fail #212 closes
unmerged and the result goes to `main` in its own journal PR (spec §9.2).
