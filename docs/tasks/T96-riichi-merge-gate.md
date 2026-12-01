---
reads:
  - docs/superpowers/specs/2026-11-23-riichi-prototype-design.md  # §6 removal, §9.3 amendments
  - docs/superpowers/plans/2026-11-28-riichi-prototype.md
  - docs/tasks/T95-riichi-playtest-log.md  # what to remove
  - docs/spec/product.md
  - docs/spec/ui-i18n.md
  - docs/plan/traceability.md
---

# T96 — After a pass: strip the log, amend the spec

```yaml
task_id: T96
title: "After a pass: strip the log, amend the spec"
milestone: M9 — Riichi Prototype
priority: P1
estimate: M
wave: W6
depends_on: [T95]
parallel_safe: false
paths:
  - src/app/
  - src/components/GameOverScreen/
  - src/i18n/messages.ts
  - docs/spec/product.md
  - docs/spec/ui-i18n.md
  - docs/plan/traceability.md
```

## Gate

Start only after the playtest has passed, and its result is on `main` in a
journal PR that says so (spec §6.1, §9.2). On a fail this task never runs:
#212 closes unmerged.

## Why

Riichi merges as a mode, not as a playtest rig. The log was an exception for
the preview only (journal 2026-11-23), and `docs/spec/**` stays canonical, so
the spec must describe Riichi before the PR can merge.

## Steps

- [ ] **1. Strip the log.** Delete `src/app/playtestLog.ts`, its test, `src/app/usePlaytestLog.test.ts`,
  `src/app/usePlaytestLog.ts`, the App wiring, the `playtestLog` prop and
  button on `GameOverScreen` with their tests, and the `playtest` copy
  section. Keep `docs/research/game-modes/06-riichi/sims/score-playtest.ts`
  and its fixture.

- [ ] **2. Nothing else depended on it.** `git grep -n -i playtest src`
  prints nothing, and `npx vitest run --reporter=default` is green with no
  test edited outside the deleted ones.

- [ ] **3. Amend the spec,** per spec §9.3, describing Riichi with the stake
  Ori picked:
  - `product.md`: §1.1 (three modes), §1.3 (Riichi's opening state), §1.5
    (the points headline) and a new §1.5b (Riichi points), §1.6 (the bust),
    §1.7 (the locked overflow), §1.9 (points, best tsumo, the ride), §1.10
    (the HUD, the strip, the controls, game over, the title), §1.11 (`D` and
    `T`), §1.17 (one sentence: Riichi's pot is not a difficulty curve, for
    the design's §2 reasons, beside the sentence on Classic's descent).
  - `ui-i18n.md`: §1.12 (the strip in the screen order, the feedback
    scroll beside the discard scroll, and the held places and focus moves
    that keep a press from moving the page), §1.14 (the copy, including the
    keyboard line), §1.15 (the Riichi share format).
  - `traceability.md`: rows from R-54 for each new requirement, naming
    T91–T95 and their tests as evidence.

- [ ] **4. Gates.** `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.

- [ ] **5. Commit,** then mark #212 ready.
  ```bash
  git add -A src docs/spec docs/plan/traceability.md
  git commit -m "chore(riichi): strip the playtest log and write Riichi into the spec" \
    -m "Task: T96" \
    -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01Y91k1fJ7hCpQFd6dKrZ2aU"
  ```

## Acceptance gate

- `git grep -n -i playtest src` prints nothing.
- Every §9.3 section is amended, and each new traceability row names its
  evidence.
- All five gates are green, with clean output.
