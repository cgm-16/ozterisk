import { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../i18n/I18nContext";
import { LANGUAGE_STORAGE_KEY } from "../i18n/storage";
import { FACE_RATE_END, RIICHI_STAKE } from "../game/balance";
import { getRiichiPot } from "../game/selectors";
import type { Language } from "../game/types";
import type { ShareDependencies } from "../services/sharing";
import { sequenceRandom, sequentialIds } from "../test/fixtures";
import rackStyles from "../components/TileInventory/TileInventory.module.css";
import { App, type AppDependencies } from "./App";
import type { PlaytestRecord } from "./playtestLog";

// Mirrors the 45-entry unordered-pair pool generateEquation samples from
// (src/game/generators.ts: left 1..9, right left..9), so a test can address a
// specific equation by its operands instead of an opaque random fraction.
const EQUATION_POOL: Array<[number, number]> = [];
for (let left = 1; left <= 9; left++) {
  for (let right = left; right <= 9; right++) EQUATION_POOL.push([left, right]);
}

function equationSamples(left: number, right: number): [number, number, number] {
  const a = Math.min(left, right);
  const b = Math.max(left, right);
  const index = EQUATION_POOL.findIndex(([l, r]) => l === a && r === b);
  if (index === -1) throw new Error(`No pool entry for ${left}x${right}`);
  // 0.99 clears KIND_EQUATION_RATE, forcing the uniform draw so a test can
  // still name its equation by operands. Kind-bias behaviour is covered in
  // generators.test.ts instead.
  // 0.25 stays under the 0.5 reverse threshold, so the equation keeps the
  // pool's natural (a, b) order: equation.left === a, equation.right === b.
  return [0.99, index / EQUATION_POOL.length, 0.25];
}

function rewardSample(digit: number): number {
  return digit / 10;
}

// A Classic reward first samples the face gate (§1.2); FACE_RATE_END misses it
// at every submission, so the tile is the digit.
function classicRewardSamples(digit: number): [number, number] {
  return [FACE_RATE_END, rewardSample(digit)];
}

function makeShareDependencies(): ShareDependencies {
  return { writeClipboard: vi.fn().mockResolvedValue(undefined) };
}

function renderApp(
  randomValues: number[],
  options: { initialLanguage?: Language; gameUrl?: string; strictMode?: boolean } = {},
) {
  const dependencies: AppDependencies = {
    random: sequenceRandom(...randomValues),
    nextTileId: sequentialIds(),
    gameUrl: options.gameUrl ?? "https://example.test/",
  };
  const shareDependencies = makeShareDependencies();
  const tree = (
    <I18nProvider initialLanguage={options.initialLanguage}>
      <App dependencies={dependencies} shareDependencies={shareDependencies} />
    </I18nProvider>
  );
  const utils = render(options.strictMode ? <StrictMode>{tree}</StrictMode> : tree);
  return { ...utils, dependencies, shareDependencies };
}

// GameHud and GameOverScreen both render <dt>label</dt><dd>value</dd> pairs;
// only one of those screens is ever mounted at a time, so the label text is
// unambiguous. Digit tiles show plain digit text, never these labels.
// Plays out a discard: the 8c exits, then the 8a·2 drops of any rail tile the
// discard spared, and the verdict's moments on the answer slots, which mount
// with the feedback the discard completes. jsdom runs no animations, so each
// is ended by hand, on both event names React may bind (see
// TileInventory.test's endAnimation).
function finishDeparture(): void {
  for (const stage of ["[data-departing]", "[data-seating]", "[data-moment]"]) {
    for (const cell of document.querySelectorAll(stage)) {
      fireEvent.animationEnd(cell);
      fireEvent(cell, new Event("webkitAnimationEnd", { bubbles: true }));
    }
  }
}

function hudField(label: string): string | null {
  return screen.getByText(label).nextElementSibling?.textContent ?? null;
}

// A five-round loss path: every submission below is deliberately incorrect,
// so score/rewards never grow rewards and inventory only ever shrinks. It
// drains the initial 10 tiles to exactly 1 (10-2-2-2-2-1), then the terminal
// 9x9 equation (2 slots) cannot be attempted with 1 tile.
const LOSS_ROUNDS: ReadonlyArray<{ pair: [number, number]; digits: number[] }> = [
  { pair: [2, 9], digits: [9, 8] }, // "98" != 18
  { pair: [3, 9], digits: [7, 6] }, // "76" != 27
  { pair: [4, 9], digits: [5, 4] }, // "54" != 36
  { pair: [5, 9], digits: [3, 2] }, // "32" != 45
  { pair: [1, 9], digits: [1] }, //    "1"  != 9
];
const TERMINAL_PAIR: [number, number] = [9, 9];

function lossRandomValues(): number[] {
  const values: number[] = [];
  for (const { pair } of LOSS_ROUNDS) values.push(...equationSamples(...pair));
  values.push(...equationSamples(...TERMINAL_PAIR));
  return values;
}

async function driveToGameOver(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Start Run" }));
  for (const { digits } of LOSS_ROUNDS) {
    for (const digit of digits) {
      await user.click(screen.getByRole("button", { name: `Digit ${digit}` }));
    }
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await user.click(screen.getByRole("button", { name: "Next Round" }));
  }
}

// A Classic run won at the floor. Every round is 1 × 2, a one-digit answer.
// Rounds 1–18 spend each non-2 tile incorrectly (20 → 2 tiles); rounds 19–30
// alternate a correct 2, rewarded with a 2 and a 0, and an incorrect 0, so the
// hand never exceeds the closing capacity. The values are exactly what 30
// rounds draw: the winning advance draws none (§1.8 step 0), and
// sequenceRandom throws if it tries.
const CLASSIC_WIN_ROUNDS = [
  0, 0, 1, 1, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0,
];

function classicWinRandomValues(): number[] {
  const values = [...equationSamples(1, 2)];
  CLASSIC_WIN_ROUNDS.forEach((digit, index) => {
    if (digit === 2) values.push(...classicRewardSamples(2), ...classicRewardSamples(0));
    if (index < CLASSIC_WIN_ROUNDS.length - 1) values.push(...equationSamples(1, 2));
  });
  return values;
}

async function playClassicToFloor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /^Classic/ }));
  await user.click(screen.getByRole("button", { name: "Start Run" }));
  // 84 presses over a 20-tile rack took this run to ~4.3s against Vitest's 5s
  // default, and it timed out on a loaded run. Nearly all of it was the
  // presses: userEvent's pointer sequence, and *ByRole computing every
  // button's accessible name on each query. The rounds only need the clicks,
  // so fireEvent plays them against the tiles' aria-label and the buttons'
  // text; the role queries around the run still hold the names.
  for (const digit of CLASSIC_WIN_ROUNDS) {
    fireEvent.click(screen.getAllByLabelText(new RegExp(`^Digit ${digit}`))[0]!);
    fireEvent.click(screen.getByText("Submit"));
    fireEvent.click(screen.getByText("Next Round"));
  }
}

beforeEach(() => {
  localStorage.clear();
});

describe("App", () => {
  it("starts a run from the title screen and reaches round 1", async () => {
    const user = userEvent.setup();
    renderApp([...equationSamples(2, 3)], { initialLanguage: "en" });

    expect(screen.getByRole("heading", { name: "ozterisk" })).toBeVisible();
    expect(screen.queryByText(/×/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start Run" }));

    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(hudField("Round")).toBe("1");
    expect(hudField("Score")).toBe("0");
    expect(screen.getAllByRole("button", { name: /^Digit \d$/ })).toHaveLength(10);
    expect(screen.getByRole("button", { name: "Submit" })).toBeInTheDocument();
  });

  it("orders the HUD Round, Score, Streak so rounds survived reads as the headline stat", async () => {
    const user = userEvent.setup();
    renderApp([...equationSamples(2, 3)], { initialLanguage: "en" });

    await user.click(screen.getByRole("button", { name: "Start Run" }));

    const round = screen.getByText("Round");
    const score = screen.getByText("Score");
    const streak = screen.getByText("Streak");

    // DOCUMENT_POSITION_FOLLOWING (4) means the argument node comes after `this` node.
    expect(round.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(score.compareDocumentPosition(streak) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Regression guard for the `.primary` emphasis class actually winning the
  // cascade: `.entry dd` and `.primary` alone are NOT equal specificity
  // (0,1,1 vs 0,1,0), so `.entry dd` silently wins regardless of source
  // order and the emphasis never renders. Reading getComputedStyle catches
  // that class of bug; comparing className strings would not.
  it("renders Round's value at a larger computed font size than Score's", async () => {
    const user = userEvent.setup();
    renderApp([...equationSamples(2, 3)], { initialLanguage: "en" });

    await user.click(screen.getByRole("button", { name: "Start Run" }));

    const roundValue = screen.getByText("Round").nextElementSibling as HTMLElement;
    const scoreValue = screen.getByText("Score").nextElementSibling as HTMLElement;

    const roundFontSize = parseFloat(getComputedStyle(roundValue).fontSize);
    const scoreFontSize = parseFloat(getComputedStyle(scoreValue).fontSize);

    expect(roundFontSize).toBeGreaterThan(scoreFontSize);
  });

  it("resolves a correct answer through reward, overflow, and an exact discard that advances the round on its own", async () => {
    const user = userEvent.setup();
    const randomValues = [
      ...equationSamples(2, 3), // round 1: product 6, one answer slot
      rewardSample(0),
      rewardSample(1), // two reward tiles: digits 0 and 1
      ...equationSamples(4, 5), // round 2: product 20, two answer slots
    ];
    renderApp(randomValues, { initialLanguage: "en" });

    await user.click(screen.getByRole("button", { name: "Start Run" }));
    await user.click(screen.getByRole("button", { name: "Digit 6" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(hudField("Score")).toBe("1");
    expect(hudField("Streak")).toBe("1");
    expect(screen.getByRole("status")).toHaveTextContent("Correct");
    expect(screen.getByText("Choose a tile to discard.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm Discard" })).not.toBeInTheDocument();

    // A forced single-tile excess collapses to one tap: marking an old
    // (non-reward) tile completes the discard immediately, no Confirm needed.
    await user.click(screen.getByRole("button", { name: "Digit 9" }));

    // No Confirm is ever rendered, so its absence proves nothing; check the
    // overflow instruction itself is gone: that only happens once the marking
    // TOGGLE_DISCARD has actually advanced the phase past "overflow".
    expect(screen.queryByText("Choose a tile to discard.")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Correct");
    expect(screen.getByRole("button", { name: "Digit 0, New tile" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Digit 1, New tile" })).toBeInTheDocument();

    // No Next Round after a discard (§1.7): the round advances once the
    // departing tile has played.
    expect(screen.queryByRole("button", { name: "Next Round" })).not.toBeInTheDocument();
    finishDeparture();

    expect(screen.getByText("4 × 5 =")).toBeInTheDocument();
    expect(hudField("Round")).toBe("2");
    expect(screen.getAllByRole("button", { name: /^Digit \d$/ })).toHaveLength(10);

    // §1.16 / AGENTS.md: no game field ever enters storage, even after a full round.
    expect(localStorage.length).toBe(0);
  });

  it("deals Classic twenty tiles, two of each digit, and states its live capacity", async () => {
    const user = userEvent.setup();
    const randomValues = [
      ...equationSamples(2, 3), // round 1: product 6; submit a 5, incorrect
      ...equationSamples(2, 3), // round 2: again incorrect, the sealing submission
    ];
    renderApp(randomValues, { initialLanguage: "en" });

    await user.click(screen.getByRole("button", { name: /^Classic/ }));
    await user.click(screen.getByRole("button", { name: "Start Run" }));

    const digits = screen.getAllByRole("button", { name: /^Digit \d$/ }).map((tile) => tile.textContent);
    expect(digits).toEqual(["0","0","1","1","2","2","3","3","4","4","5","5","6","6","7","7","8","8","9","9"]);
    expect(hudField("Capacity")).toBe("20");
    // The figure replaces the pip meter; ten pips would contradict twenty.
    expect(screen.queryByRole("img", { name: /^Capacity/ })).not.toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Digit 5" })[0]!);
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await user.click(screen.getByRole("button", { name: "Next Round" }));
    await user.click(screen.getAllByRole("button", { name: "Digit 5" })[0]!);
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(hudField("Capacity")).toBe("19");
  });

  it("completes a Classic run at the floor without drawing an equation for it", async () => {
    const user = userEvent.setup();
    renderApp(classicWinRandomValues(), { initialLanguage: "en" });

    await playClassicToFloor(user);

    expect(screen.getByRole("heading", { name: "Run Complete" })).toBeInTheDocument();
  });

  it("keeps Classic through Play Again, dealing twenty tiles at capacity 20", async () => {
    const user = userEvent.setup();
    renderApp([...classicWinRandomValues(), ...equationSamples(2, 3)], { initialLanguage: "en" });

    await playClassicToFloor(user);
    await user.click(screen.getByRole("button", { name: "Play Again" }));

    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Digit \d$/ })).toHaveLength(20);
    expect(hudField("Capacity")).toBe("20");
  });

  it("keeps Classic through R as well, dealing twenty tiles at capacity 20", async () => {
    const user = userEvent.setup();
    renderApp([...classicWinRandomValues(), ...equationSamples(2, 3)], { initialLanguage: "en" });

    await playClassicToFloor(user);
    await user.keyboard("r");

    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Digit \d$/ })).toHaveLength(20);
    expect(hudField("Capacity")).toBe("20");
  });

  it("grants no reward and resets the streak on an incorrect answer, then advances via Next Round", async () => {
    const user = userEvent.setup();
    const randomValues = [
      ...equationSamples(2, 3), // round 1: correct, to establish a streak worth resetting
      rewardSample(0),
      rewardSample(1),
      ...equationSamples(4, 5), // round 2: incorrect
      ...equationSamples(1, 2), // round 3, reached via Next Round
    ];
    renderApp(randomValues, { initialLanguage: "en" });

    await user.click(screen.getByRole("button", { name: "Start Run" }));
    await user.click(screen.getByRole("button", { name: "Digit 6" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    await user.click(screen.getByRole("button", { name: "Digit 9" })); // completes the forced single discard
    finishDeparture(); // and the round advances on its own

    expect(hudField("Streak")).toBe("1");

    // Round 2: "4 x 5 = 20"; deliberately submit "87" instead.
    await user.click(screen.getByRole("button", { name: "Digit 8" }));
    await user.click(screen.getByRole("button", { name: "Digit 7" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(screen.getByRole("status")).toHaveTextContent("Incorrect");
    expect(screen.getByText("Your answer: 87")).toBeInTheDocument();
    expect(screen.getByText("Correct answer: 20")).toBeInTheDocument();
    expect(hudField("Score")).toBe("1"); // unchanged: no reward for an incorrect answer
    expect(hudField("Streak")).toBe("0"); // reset
    expect(hudField("Round")).toBe("2"); // feedback: round === totalRounds

    await user.click(screen.getByRole("button", { name: "Next Round" }));

    expect(screen.getByText("1 × 2 =")).toBeInTheDocument();
    expect(hudField("Round")).toBe("3");
  });

  it("reaches game over when the next equation exceeds the surviving inventory, keeping the terminal equation visible", async () => {
    const user = userEvent.setup();
    renderApp(lossRandomValues(), { initialLanguage: "en" });

    await driveToGameOver(user);

    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(screen.getByText("9 × 9 =")).toBeInTheDocument(); // terminal equation stays visible (§1.10)
    // §1.8 keeps the equation to explain the loss, so the explanation has to be
    // on screen too. Without it the equation reads as an unanswered prompt.
    expect(screen.getByText("Not enough tiles left to answer.")).toBeInTheDocument();
    expect(hudField("Score")).toBe("0"); // every submission above was incorrect
    expect(hudField("Rounds played")).toBe("5");
    expect(hudField("Longest streak")).toBe("0");
    expect(screen.getByRole("button", { name: "Play Again" })).toBeInTheDocument();
  });

  it("starts a fresh run at round 1 with reset inventory and statistics via Play Again", async () => {
    const user = userEvent.setup();
    const randomValues = [...lossRandomValues(), ...equationSamples(2, 3)]; // +1 equation for the restarted run
    renderApp(randomValues, { initialLanguage: "en" });

    await driveToGameOver(user);
    await user.click(screen.getByRole("button", { name: "Play Again" }));

    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(hudField("Round")).toBe("1");
    expect(hudField("Score")).toBe("0");
    expect(hudField("Streak")).toBe("0");
    expect(screen.getAllByRole("button", { name: /^Digit \d$/ })).toHaveLength(10);
  });

  it("restarts via R on the game over screen, even when a non-Play-Again button has focus", async () => {
    const user = userEvent.setup();
    // Exactly 18 (driveToGameOver) + 3 (the restart draw) = 21 values, rendered
    // under Strict Mode: a doubled handleRestart would consume 3 extra samples
    // and sequenceRandom would throw "Random sequence exhausted" rather than
    // silently passing.
    const randomValues = [...lossRandomValues(), ...equationSamples(2, 3)];
    const { shareDependencies } = renderApp(randomValues, {
      initialLanguage: "en",
      strictMode: true,
    });

    await driveToGameOver(user);
    screen.getByRole("button", { name: "Share" }).focus();

    await user.keyboard("r");

    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(hudField("Round")).toBe("1");
    expect(shareDependencies.writeClipboard).not.toHaveBeenCalled();
  });

  it("restarts on the key at R's physical position when the key value is not r", async () => {
    const user = userEvent.setup();
    renderApp([...lossRandomValues(), ...equationSamples(2, 3)], { initialLanguage: "en" });

    await driveToGameOver(user);

    // A Korean IME hands the keydown a jamo rather than "r"; only event.code
    // still carries the physical key, so the binding accepts either property.
    fireEvent.keyDown(window, { key: "ㄱ", code: "KeyR" });

    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(hudField("Round")).toBe("1");
  });

  it("does not restart on Enter on the game over screen; a focused button keeps its own behavior", async () => {
    const user = userEvent.setup();
    // §1.11 gives gameOver no global Enter shortcut, so no restart draw is
    // budgeted: a restart here exhausts the sequence as well as failing below.
    const { shareDependencies } = renderApp(lossRandomValues(), { initialLanguage: "en" });

    await driveToGameOver(user);
    screen.getByRole("button", { name: "Share" }).focus();

    await user.keyboard("{Enter}");

    // Enter reaches the focused button and stops there: Share runs, the score
    // screen survives to be read.
    await waitFor(() => expect(shareDependencies.writeClipboard).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(hudField("Rounds played")).toBe("5");
  });

  it("survives the stray Enter of a Submit/Enter rhythm arriving after the phase flips", async () => {
    const user = userEvent.setup();
    // One equation past the loss path, so a restart draws a run and this fails
    // on the assertion below rather than on "Random sequence exhausted".
    renderApp([...lossRandomValues(), ...equationSamples(2, 3)], { initialLanguage: "en" });

    // The rhythm that produces the defect, entirely by keyboard: digits, Enter
    // to submit, Enter to advance. The last of those Enters flips the phase to
    // gameOver, and the player's next tap is already in flight.
    await user.click(screen.getByRole("button", { name: "Start Run" }));
    for (const { digits } of LOSS_ROUNDS) {
      for (const digit of digits) await user.keyboard(String(digit));
      await user.keyboard("{Enter}"); // submit
      await user.keyboard("{Enter}"); // next round
    }

    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(document.activeElement?.tagName).toBe("BODY");

    await user.keyboard("{Enter}");

    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(hudField("Rounds played")).toBe("5");
  });

  it("changes language mid-answering immediately, without resetting the run", async () => {
    const user = userEvent.setup();
    renderApp([...equationSamples(2, 3)], { initialLanguage: "en" });

    await user.click(screen.getByRole("button", { name: "Start Run" }));
    await user.click(screen.getByRole("button", { name: "Digit 6" })); // fills the single answer slot

    const submitButtonEn = screen.getByRole("button", { name: "Submit" });
    expect(submitButtonEn).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "한국어" }));

    // Copy switches live; the run itself (equation, HUD, selection) is untouched.
    expect(screen.getByText("2 × 3 =")).toBeInTheDocument();
    expect(hudField("라운드")).toBe("1");
    const submitButtonKo = screen.getByRole("button", { name: "제출" });
    expect(submitButtonKo).toBe(submitButtonEn); // same node: not remounted
    expect(submitButtonKo).toBeEnabled(); // selection survived: still ready to submit
  });

  it("returns to the title phase on a fresh mount while the saved language persists", async () => {
    const user = userEvent.setup();
    const first = renderApp([...equationSamples(2, 3)]); // no forced language: reads storage like production

    await user.click(screen.getByRole("button", { name: "Start Run" }));
    await user.click(screen.getByRole("button", { name: "한국어" }));
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("ko");

    first.unmount(); // simulates a page reload discarding all in-memory state

    renderApp([]); // fresh mount: I18nProvider re-reads storage; App starts a new reducer

    expect(screen.getByRole("heading", { name: "ozterisk" })).toBeInTheDocument(); // back to title
    expect(screen.getByRole("button", { name: "게임 시작" })).toBeInTheDocument(); // language persisted
  });

  it("does not consume extra random samples under React.StrictMode across start, submit, discard, and next round", async () => {
    const user = userEvent.setup();
    const scriptedValues = [
      ...equationSamples(2, 3), // round 1 equation
      rewardSample(0),
      rewardSample(1), // reward tiles for the correct submission
      ...equationSamples(4, 5), // round 2 equation
    ];
    let calls = 0;
    const random = () => {
      const value = scriptedValues[calls];
      if (value === undefined) throw new Error("Random sequence exhausted");
      calls += 1;
      return value;
    };
    const dependencies: AppDependencies = {
      random,
      nextTileId: sequentialIds(),
      gameUrl: "https://example.test/",
    };

    render(
      <StrictMode>
        <I18nProvider initialLanguage="en">
          <App dependencies={dependencies} shareDependencies={makeShareDependencies()} />
        </I18nProvider>
      </StrictMode>,
    );

    expect(calls).toBe(0); // mounting/rendering the title screen consumes nothing

    await user.click(screen.getByRole("button", { name: "Start Run" }));
    expect(calls).toBe(3); // START_RUN: one equation draw (gate + pair + order), not doubled by Strict Mode

    await user.click(screen.getByRole("button", { name: "Digit 6" }));
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(calls).toBe(5); // SUBMIT_CORRECT: two reward tiles

    await user.click(screen.getByRole("button", { name: "Digit 9" })); // completes the forced single discard
    expect(calls).toBe(5); // completing the discard draws no randomness

    finishDeparture(); // the discard settles and the round advances on its own
    expect(calls).toBe(8); // NEXT_ROUND: one more equation draw (gate + pair + order)
  });
});

// Riichi deals Endless's full hand of one of each digit, so every correct
// answer outside a ride overflows. Each round here is 2 × 3: the 6 is spent,
// a 6 and a 9 come back, and the 9 perches on the rail. Outside a ride the
// discard takes the seated 9, so the hand is 0–9 again; in a ride the lock
// drops the perched 9 itself.
const RIICHI_PAIR: [number, number] = [2, 3];
const RIICHI_REWARDS = [rewardSample(6), rewardSample(9)];

// The draws for earnStakeAndDeclareInOverflow: the opening equation, then for
// each of the RIICHI_STAKE correct answers its rewards and the next equation,
// the last of which is the draw after the declaring discard.
function earnStakeAndDeclareSamples(): number[] {
  const values = [...equationSamples(...RIICHI_PAIR)];
  for (let answer = 0; answer < RIICHI_STAKE; answer++) {
    values.push(...RIICHI_REWARDS, ...equationSamples(...RIICHI_PAIR));
  }
  return values;
}

async function answerRiichiPair(user: ReturnType<typeof userEvent.setup>) {
  await user.keyboard("6");
  await user.click(screen.getByRole("button", { name: "Submit" }));
}

// Starts a Riichi run and answers until Points reaches RIICHI_STAKE, declaring
// in the last overflow before its discard. Returns with a ride declared and
// the next equation on screen.
async function earnStakeAndDeclareInOverflow(
  user: ReturnType<typeof userEvent.setup>,
  declare = () => user.click(screen.getByRole("button", { name: `Riichi · stake ${RIICHI_STAKE}` })),
) {
  await user.click(screen.getByRole("button", { name: /^Riichi/ }));
  await user.click(screen.getByRole("button", { name: "Start Run" }));
  for (let answer = 1; answer <= RIICHI_STAKE; answer++) {
    await answerRiichiPair(user);
    if (answer === RIICHI_STAKE) await declare();
    await user.keyboard("9");
    finishDeparture();
  }
}

describe("Riichi", () => {
  it("starts a Riichi run at Points 0", async () => {
    const user = userEvent.setup();
    renderApp([...equationSamples(...RIICHI_PAIR)], { initialLanguage: "en" });
    await user.click(screen.getByRole("button", { name: /^Riichi/ }));
    await user.click(screen.getByRole("button", { name: "Start Run" }));
    expect(hudField("Points")).toBe("0");
    expect(screen.queryByText("Score")).not.toBeInTheDocument();
  });

  it("offers Riichi in the overflow that earns the stake, and advances on its own after the discard", async () => {
    const user = userEvent.setup();
    renderApp(earnStakeAndDeclareSamples(), { initialLanguage: "en" });
    await earnStakeAndDeclareInOverflow(user);
    expect(hudField("Points")).toBe("0");
    expect(hudField("Round")).toBe(String(RIICHI_STAKE + 1));
    expect(screen.getByRole("button", { name: "Submit" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Riichi: pot 0,/ })).toBeInTheDocument();
  });

  // Focus lands on the rack rather than a tile: Enter or Space on a focused
  // tile would mark it, and one mark completes the discard unchosen.
  it("keeps the pressed Riichi's place in the overflow and hands focus to the rack, where Enter and Space mark nothing", async () => {
    const user = userEvent.setup();
    renderApp(earnStakeAndDeclareSamples(), { initialLanguage: "en" });
    const riichi = `Riichi · stake ${RIICHI_STAKE}`;
    await earnStakeAndDeclareInOverflow(user, async () => {
      await user.click(screen.getByRole("button", { name: riichi }));
      expect(screen.queryByRole("button", { name: riichi })).not.toBeInTheDocument();
      expect(screen.getByText(riichi).closest("button")).not.toBeVisible();
      expect(document.activeElement).toBe(document.querySelector(`.${rackStyles.rack}`));

      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      expect(screen.getByText("Choose a tile to discard.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Marked for discard$/ })).not.toBeInTheDocument();
      expect(document.querySelector("[data-departing]")).toBeNull();
    });
    expect(hudField("Points")).toBe("0");
  });

  it("stops Space on the rack the Riichi press focused from scrolling the page", async () => {
    const user = userEvent.setup();
    renderApp(earnStakeAndDeclareSamples(), { initialLanguage: "en" });
    await earnStakeAndDeclareInOverflow(user, async () => {
      await user.click(screen.getByRole("button", { name: `Riichi · stake ${RIICHI_STAKE}` }));
      const rack = document.querySelector(`.${rackStyles.rack}`)!;
      expect(document.activeElement).toBe(rack);
      expect(fireEvent.keyDown(rack, { key: " " }), "keydown not cancelled").toBe(false);
    });
  });

  // Two answers in the ride, each locked rather than overflowing: its rewards,
  // then the equation Next Round draws, then the second answer's rewards.
  const rideSamples = () => [
    ...earnStakeAndDeclareSamples(),
    ...RIICHI_REWARDS,
    ...equationSamples(...RIICHI_PAIR),
    ...RIICHI_REWARDS,
  ];
  const tsumoLabel = `Tsumo · bank ${getRiichiPot(2) + RIICHI_STAKE}`;

  async function rideTwoAnswers(user: ReturnType<typeof userEvent.setup>) {
    await earnStakeAndDeclareInOverflow(user);
    await answerRiichiPair(user);
    await user.click(screen.getByRole("button", { name: "Next Round" }));
    await answerRiichiPair(user);
  }

  it("rides two answers and banks the pot with the stake back", async () => {
    const user = userEvent.setup();
    renderApp(rideSamples(), { initialLanguage: "en" });
    await rideTwoAnswers(user);
    expect(hudField("Points")).toBe("2");
    await user.click(screen.getByRole("button", { name: tsumoLabel }));
    expect(hudField("Points")).toBe(String(2 + getRiichiPot(2) + RIICHI_STAKE));
    // Tsumo keeps its place, hidden, and focus moves on to Next Round.
    expect(screen.queryByRole("button", { name: tsumoLabel })).not.toBeInTheDocument();
    expect(screen.getByText(tsumoLabel).closest("button")).not.toBeVisible();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Next Round" }));
  });

  // Review focus 2: a doubled key press must not declare or bank twice.
  it("declares once on D pressed twice", async () => {
    const user = userEvent.setup();
    renderApp(earnStakeAndDeclareSamples(), { initialLanguage: "en" });
    let before = Number.NaN;
    await earnStakeAndDeclareInOverflow(user, async () => {
      before = Number(hudField("Points"));
      await user.keyboard("dd");
    });
    expect(Number(hudField("Points"))).toBe(before - RIICHI_STAKE);
  });

  it("banks once on T pressed twice, and a D after it changes nothing", async () => {
    const user = userEvent.setup();
    renderApp(rideSamples(), { initialLanguage: "en" });
    await rideTwoAnswers(user);
    await user.keyboard("tt");
    const banked = String(2 + getRiichiPot(2) + RIICHI_STAKE);
    expect(hudField("Points")).toBe(banked);
    await user.keyboard("d");
    expect(hudField("Points")).toBe(banked);
    expect(screen.queryByRole("img", { name: /^Riichi: pot/ })).not.toBeInTheDocument();
  });
  // A correct answer inside a ride overflows, and the lock drops the newest
  // tile itself: the round waits for Next Round, and the drop never reaches the
  // auto-advance a discard's exit does. Its rewards, then the equation Next
  // Round draws, follow the declaring overflow's draws.
  it("locks the rack on an overflow in a ride, waits for Next Round, and busts on a later miss", async () => {
    const user = userEvent.setup();
    renderApp(
      [...earnStakeAndDeclareSamples(), ...RIICHI_REWARDS, ...equationSamples(...RIICHI_PAIR)],
      { initialLanguage: "en" },
    );
    await earnStakeAndDeclareInOverflow(user);
    const points = hudField("Points");
    const round = hudField("Round");

    await answerRiichiPair(user);
    expect(screen.getByText("Rack locked: the newest tile, 9, slid off.")).toBeInTheDocument();
    expect(document.querySelector("[data-departing]")).not.toBeNull();
    finishDeparture();
    expect(document.querySelector("[data-departing]")).toBeNull();
    expect(hudField("Round")).toBe(round); // the round did not advance on its own
    expect(screen.getByRole("button", { name: "Next Round" })).toBeInTheDocument();
    expect(hudField("Points")).toBe(String(Number(points) + 1));

    await user.click(screen.getByRole("button", { name: "Next Round" }));
    expect(hudField("Round")).toBe(String(Number(round) + 1));
    const beforeBust = hudField("Points");
    await user.keyboard("5");
    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByText(`Bust: the pot of ${getRiichiPot(1)} and your stick are lost.`)).toBeInTheDocument();
    expect(hudField("Points")).toBe(beforeBust);
  });

  // The scripted run: the stake earned and declared, one answer ridden and
  // banked, then 9 × 9 missed with two tiles a round until the rack runs out.
  // Its figures come from the dials and the loop, never from literals.
  const RIDDEN_ANSWERS = 1;
  const MISSES: ReadonlyArray<[number, number]> = [[9, 8], [7, 6], [5, 4], [3, 2], [1, 0]];
  const PLAYED_ROUNDS = RIICHI_STAKE + RIDDEN_ANSWERS + MISSES.length;
  const BEST_TSUMO = getRiichiPot(RIDDEN_ANSWERS);
  // The points earned for the stake are the stake paid; each ridden answer adds
  // its plain point, and Tsumo returns the pot with the stake.
  const FINAL_POINTS = RIDDEN_ANSWERS + BEST_TSUMO + RIICHI_STAKE;

  async function playRiichiToGameOver(user: ReturnType<typeof userEvent.setup>) {
    await earnStakeAndDeclareInOverflow(user);
    await answerRiichiPair(user);
    await user.click(screen.getByRole("button", { name: `Tsumo · bank ${BEST_TSUMO + RIICHI_STAKE}` }));
    for (const digits of MISSES) {
      await user.click(screen.getByRole("button", { name: "Next Round" }));
      await user.keyboard(digits.join(""));
      await user.click(screen.getByRole("button", { name: "Submit" }));
    }
    await user.click(screen.getByRole("button", { name: "Next Round" }));
  }

  const missSamples = () => [
    ...equationSamples(9, 9),
    ...MISSES.flatMap(() => equationSamples(9, 9)),
  ];

  it("ends a Riichi run on Points and Best tsumo, and Copy writes the Riichi share text", async () => {
    const user = userEvent.setup();
    const { shareDependencies } = renderApp(
      [...earnStakeAndDeclareSamples(), ...RIICHI_REWARDS, ...missSamples()],
      { initialLanguage: "en" },
    );
    await playRiichiToGameOver(user);

    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(hudField("Points")).toBe(String(FINAL_POINTS));
    expect(hudField("Rounds played")).toBe(String(PLAYED_ROUNDS));
    expect(hudField("Best tsumo")).toBe(String(BEST_TSUMO));
    expect(screen.queryByText("Score")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy Result" }));
    await waitFor(() => expect(shareDependencies.writeClipboard).toHaveBeenCalledTimes(1));
    expect(shareDependencies.writeClipboard).toHaveBeenCalledWith(
      `ozterisk Riichi — Points: ${FINAL_POINTS}\nRounds: ${PLAYED_ROUNDS}\nBest tsumo: ${BEST_TSUMO}\n\nCan you beat it?\nhttps://example.test/`,
    );
  });
  // The playtest log: the scripted run declares, rides one answer and banks,
  // passes once in an overflow, then misses until the rack runs out. One record
  // is built per draw as the script plays, from the dials and the loop.
  describe("playtest log", () => {
    const COPY_LOG = "Copy playtest log";
    const FULL_RACK = "0123456789";
    const rackAfter = (spent: number[]) =>
      [...FULL_RACK].filter((digit) => !spent.includes(Number(digit))).join("");

    // A record's lines come out in this key order, so the literal below keeps it.
    function record(run: number, round: number, fields: Omit<PlaytestRecord, "run" | "round" | "stake">) {
      return JSON.stringify({ run, round, stake: RIICHI_STAKE, ...fields });
    }

    function firstRunLines(): string[] {
      const lines: string[] = [];
      let round = 0;
      // The points earned toward the stake: no call yet, until the last.
      for (let answer = 1; answer <= RIICHI_STAKE; answer++) {
        const declared = answer === RIICHI_STAKE;
        lines.push(
          record(1, ++round, {
            rack: FULL_RACK,
            points: declared ? 0 : answer,
            ride: declared ? { answers: 0, pot: 0 } : null,
            event: "correct",
            choice: declared ? "declare" : "none",
          }),
        );
      }
      lines.push(
        record(1, ++round, { rack: FULL_RACK, points: FINAL_POINTS, ride: null, event: "tsumo", choice: "tsumo" }),
      );
      lines.push(
        record(1, ++round, { rack: FULL_RACK, points: FINAL_POINTS + 1, ride: null, event: "correct", choice: "pass" }),
      );
      const spent: number[] = [];
      for (const digits of MISSES) {
        spent.push(...digits);
        const rack = rackAfter(spent);
        lines.push(
          record(1, ++round, {
            rack,
            points: FINAL_POINTS + 1,
            ride: null,
            event: "miss",
            choice: rack.length >= 2 ? "pass" : "none",
          }),
        );
      }
      return lines;
    }

    // The second run misses from the start, with no points to call on.
    function secondRunLines(): string[] {
      const spent: number[] = [];
      return MISSES.map((digits, index) => {
        spent.push(...digits);
        return record(2, index + 1, { rack: rackAfter(spent), points: 0, ride: null, event: "miss", choice: "none" });
      });
    }

    async function playLoggedRun(user: ReturnType<typeof userEvent.setup>) {
      await earnStakeAndDeclareInOverflow(user);
      await answerRiichiPair(user);
      await user.click(screen.getByRole("button", { name: `Tsumo · bank ${BEST_TSUMO + RIICHI_STAKE}` }));
      await user.click(screen.getByRole("button", { name: "Next Round" }));
      // The pass: a correct answer outside a ride overflows, and the discard is
      // made without declaring.
      await answerRiichiPair(user);
      await user.keyboard("9");
      finishDeparture();
      for (const digits of MISSES) {
        await user.keyboard(digits.join(""));
        await user.click(screen.getByRole("button", { name: "Submit" }));
        await user.click(screen.getByRole("button", { name: "Next Round" }));
      }
    }

    const loggedSamples = () => [
      ...earnStakeAndDeclareSamples(),
      ...RIICHI_REWARDS,
      ...equationSamples(...RIICHI_PAIR),
      ...RIICHI_REWARDS,
      ...missSamples(),
      ...missSamples(),
    ];

    it.each([false, true])(
      "copies every run's records in run and round order, one per draw (StrictMode %s)",
      async (strictMode) => {
        const user = userEvent.setup();
        const { shareDependencies } = renderApp(loggedSamples(), { initialLanguage: "en", strictMode });
        await playLoggedRun(user);

        expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: COPY_LOG }));
        await waitFor(() => expect(shareDependencies.writeClipboard).toHaveBeenCalledTimes(1));
        expect(shareDependencies.writeClipboard).toHaveBeenLastCalledWith(firstRunLines().join("\n"));
        expect(screen.getByRole("status")).toHaveTextContent("Result copied.");

        // Play Again without copying anything more, then a short second run.
        await user.click(screen.getByRole("button", { name: "Play Again" }));
        for (const digits of MISSES) {
          await user.keyboard(digits.join(""));
          await user.click(screen.getByRole("button", { name: "Submit" }));
          await user.click(screen.getByRole("button", { name: "Next Round" }));
        }
        await user.click(screen.getByRole("button", { name: COPY_LOG }));
        await waitFor(() => expect(shareDependencies.writeClipboard).toHaveBeenCalledTimes(2));
        expect(shareDependencies.writeClipboard).toHaveBeenLastCalledWith(
          [...firstRunLines(), ...secondRunLines()].join("\n"),
        );
      },
    );

    it("renders no such button at an Endless game over", async () => {
      const user = userEvent.setup();
      renderApp(lossRandomValues(), { initialLanguage: "en" });
      await driveToGameOver(user);
      expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: COPY_LOG })).not.toBeInTheDocument();
    });

    it("renders no such button at a Classic win", async () => {
      const user = userEvent.setup();
      renderApp(classicWinRandomValues(), { initialLanguage: "en" });
      await playClassicToFloor(user);
      expect(screen.getByRole("heading", { name: "Run Complete" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: COPY_LOG })).not.toBeInTheDocument();
    });
  });
});
