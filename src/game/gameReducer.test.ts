import { describe, expect, it } from "vitest";
import type { Digit, GameAction, GameState, RiichiState } from "./types";
import { gameReducer } from "./gameReducer";
import { createInitialInventory, createTitleState, sortTiles } from "./factories";
import {
  getAnswerLength,
  getCapacity,
  getOverflowCount,
  canCallTsumo,
  canDeclareRiichi,
  getRewardCount,
  getRiichiPot,
  isClassicWin,
  tileDigits,
} from "./selectors";
import {
  CLASSIC_FLOOR,
  CLASSIC_SEAL_EVERY,
  CLASSIC_START_CAPACITY,
  RIICHI_RIDE_LIMIT,
  RIICHI_STAKE,
} from "./balance";
import {
  makeAnsweringState,
  makeEquation,
  makeFaceTile,
  makeFeedbackState,
  makeGameOverState,
  makeOverflowState,
  makeRiichiState,
  makeTile,
  sequentialIds,
} from "../test/fixtures";

describe("START_RUN", () => {
  it("starts a new run in the answering phase at round 1 with the provided inventory and reset statistics", () => {
    const priorState: GameState = {
      ...createTitleState(),
      phase: "gameOver",
      score: 5,
      round: 6,
      totalRounds: 5,
      currentStreak: 2,
      longestStreak: 4,
      lastResult: {
        kind: "incorrect",
        submittedValue: 12,
        correctValue: 15,
        submittedTiles: [],
        rewardTileIds: [],
      },
    };
    const equation = makeEquation(3, 4);
    const inventory = createInitialInventory(sequentialIds());

    const next = gameReducer(priorState, { type: "START_RUN", mode: "endless", equation, inventory });

    expect(next).toEqual({
      phase: "answering",
      mode: "endless",
      equation,
      inventory,
      selectedTiles: [],
      pendingDiscards: [],
      score: 0,
      round: 1,
      totalRounds: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastResult: null,
    });
  });
});

describe("SELECT_TILE", () => {
  it("moves an exact tile into the next ordered answer slot", () => {
    const state = makeAnsweringState(makeEquation(7, 8));
    const tile = state.inventory.find((item) => tileDigits(item)[0] === 5)!;
    const next = gameReducer(state, { type: "SELECT_TILE", tileId: tile.id });
    expect(next.selectedTiles).toEqual([tile]);
    expect(next.inventory).not.toContainEqual(tile);
  });

  it("treats duplicate-digit tiles as distinct entities addressed by exact ID", () => {
    const tileA = makeTile(5, "tile-a");
    const tileB = makeTile(5, "tile-b");
    const state = makeAnsweringState(makeEquation(9, 9), { inventory: [tileA, tileB] });

    const afterFirst = gameReducer(state, { type: "SELECT_TILE", tileId: tileA.id });
    const afterSecond = gameReducer(afterFirst, { type: "SELECT_TILE", tileId: tileB.id });

    expect(afterSecond.selectedTiles[0]).toBe(tileA);
    expect(afterSecond.selectedTiles[1]).toBe(tileB);
    expect(afterSecond.inventory).toEqual([]);
    // the original inventory array passed via overrides must be untouched
    expect(state.inventory).toHaveLength(2);
  });

  it("is a no-op when the answer slots are already full", () => {
    const selected = [makeTile(9, "tile-selected")];
    const extra = makeTile(2, "tile-extra");
    const state = makeAnsweringState(makeEquation(3, 3), {
      inventory: [extra],
      selectedTiles: selected,
    });

    const next = gameReducer(state, { type: "SELECT_TILE", tileId: extra.id });

    expect(next).toBe(state);
  });

  it("is a no-op when the tile ID is not present in inventory", () => {
    const state = makeAnsweringState(makeEquation(3, 3));

    const next = gameReducer(state, { type: "SELECT_TILE", tileId: "missing-tile" });

    expect(next).toBe(state);
  });

  it("is a no-op outside the answering phase", () => {
    const state = makeFeedbackState(makeEquation(3, 3));
    const tile = state.inventory[0]!;

    const next = gameReducer(state, { type: "SELECT_TILE", tileId: tile.id });

    expect(next).toBe(state);
  });
});

describe("RETURN_TILE", () => {
  it("removes the exact selected tile and re-sorts it into inventory", () => {
    const selectedTile = makeTile(4, "tile-selected");
    const inventory = [makeTile(1, "tile-a"), makeTile(6, "tile-b")];
    const state = makeAnsweringState(makeEquation(3, 3), {
      inventory,
      selectedTiles: [selectedTile],
    });

    const next = gameReducer(state, { type: "RETURN_TILE", tileId: selectedTile.id });

    expect(next.selectedTiles).toEqual([]);
    expect(next.inventory).toEqual(sortTiles([...inventory, selectedTile]));
    // the canonical tile object moves as-is; no clone or added flags
    expect(next.inventory).toContain(selectedTile);
    // the original arrays passed via overrides must be untouched
    expect(inventory).toHaveLength(2);
    expect(state.selectedTiles).toEqual([selectedTile]);
  });

  it("is a no-op when the tile ID is not present in selectedTiles", () => {
    const state = makeAnsweringState(makeEquation(3, 3), {
      selectedTiles: [makeTile(4, "tile-selected")],
    });

    const next = gameReducer(state, { type: "RETURN_TILE", tileId: "missing-tile" });

    expect(next).toBe(state);
  });

  it("is a no-op outside the answering phase", () => {
    const selectedTile = makeTile(4, "tile-selected");
    const state = makeFeedbackState(makeEquation(3, 3), { selectedTiles: [selectedTile] });

    const next = gameReducer(state, { type: "RETURN_TILE", tileId: selectedTile.id });

    expect(next).toBe(state);
  });
});

describe("SUBMIT_CORRECT", () => {
  it("sorts only the tiles that fit and leaves the newest arrival past capacity, in arrival order", () => {
    // Ten seated tiles, one spent on 3 x 3 = 9: nine stay, two come back.
    const seated = Array.from({ length: 10 }, (_, index) => makeTile(index as Digit, `seat-${index}`));
    const nine = seated[9]!;
    const state = makeAnsweringState(makeEquation(3, 3), {
      inventory: seated.slice(0, 9),
      selectedTiles: [nine],
    });
    const early = makeTile(9, "reward-early");
    const late = makeTile(0, "reward-late");

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles: [early, late] });

    expect(next.phase).toBe("overflow");
    expect(next.inventory.slice(0, 10)).toEqual(sortTiles(next.inventory.slice(0, 10)));
    // The 0 would sort first; it perches because it arrived last, not by digit.
    expect(next.inventory[10]).toEqual({ ...late, isNew: true });
  });

  it("consumes tiles in append order, updates score/streak/totalRounds exactly once, inserts N+1 sorted new reward tiles, and enters feedback within capacity", () => {
    const equation = makeEquation(7, 8); // product 56
    const tileFive = makeTile(5, "tile-five");
    const tileSix = makeTile(6, "tile-six");
    const other = makeTile(3, "tile-other");
    const state = makeAnsweringState(equation, {
      inventory: [other],
      selectedTiles: [tileFive, tileSix], // selecting 5 then 6 constructs 56
      score: 5,
      currentStreak: 1,
      longestStreak: 3,
      totalRounds: 6,
      round: 7,
    });
    // reward0 arrives from the caller with isNew: false — per product.md
    // §1.5 step 8, the reducer must mark every inserted reward as new
    // regardless of what the action payload says.
    const reward0 = makeTile(1, "reward-0", false);
    const reward1 = makeTile(4, "reward-1", true);
    const reward2 = makeTile(7, "reward-2", true);

    const next = gameReducer(state, {
      type: "SUBMIT_CORRECT",
      rewardTiles: [reward0, reward1, reward2],
    });

    expect(next.selectedTiles).toEqual([]);
    expect(next.score).toBe(6);
    expect(next.currentStreak).toBe(2);
    expect(next.longestStreak).toBe(3);
    expect(next.totalRounds).toBe(7);
    expect(next.round).toBe(next.totalRounds);
    expect(next.phase).toBe("feedback");
    expect(next.inventory).toEqual(
      sortTiles([other, { ...reward0, isNew: true }, reward1, reward2]),
    );
    expect(next.inventory.find((tile) => tile.id === reward0.id)?.isNew).toBe(true);
    expect(next.lastResult).toEqual({
      kind: "correct",
      submittedValue: 56,
      correctValue: 56,
      submittedTiles: [tileFive, tileSix],
      rewardTileIds: [reward0.id, reward1.id, reward2.id],
    });
    // the original arrays passed via overrides must be untouched
    expect(state.selectedTiles).toEqual([tileFive, tileSix]);
    expect(state.inventory).toEqual([other]);
    // the reducer must not mutate the action's reward tile objects in place
    expect(reward0.isNew).toBe(false);
  });

  it("raises longest streak when current streak exceeds the previous longest streak", () => {
    const equation = makeEquation(3, 3); // product 9
    const selected = makeTile(9, "tile-selected");
    const state = makeAnsweringState(equation, {
      inventory: [],
      selectedTiles: [selected],
      score: 4,
      currentStreak: 4,
      longestStreak: 4,
      totalRounds: 5,
      round: 6,
    });
    const rewardTiles = [makeTile(1, "reward-0", true), makeTile(2, "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next.currentStreak).toBe(5);
    expect(next.longestStreak).toBe(5);
    expect(next.round).toBe(next.totalRounds);
  });

  it("enters overflow when the post-reward inventory exceeds capacity", () => {
    const equation = makeEquation(3, 3); // product 9
    const selected = makeTile(9, "tile-selected");
    const inventory = Array.from({ length: 9 }, (_, index) =>
      makeTile((index % 9) as Digit, `tile-${index}`),
    );
    const state = makeAnsweringState(equation, { inventory, selectedTiles: [selected] });
    const rewardTiles = [makeTile(1, "reward-0", true), makeTile(2, "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next.phase).toBe("overflow");
    expect(next.inventory).toHaveLength(11);
    expect(next.round).toBe(next.totalRounds);
  });

  it("is a no-op on a repeat dispatch once the round has left the answering phase", () => {
    const equation = makeEquation(3, 3); // product 9
    const selected = makeTile(9, "tile-selected");
    const state = makeAnsweringState(equation, { inventory: [], selectedTiles: [selected] });
    const rewardTiles = [makeTile(1, "reward-0", true), makeTile(2, "reward-1", true)];

    const first = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });
    const second = gameReducer(first, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(second).toBe(first);
  });

  it("is a no-op when an Endless run is offered a face reward (§2.5)", () => {
    const equation = makeEquation(3, 3); // product 9
    const selected = makeTile(9, "tile-selected");
    const state = makeAnsweringState(equation, { mode: "endless", inventory: [], selectedTiles: [selected] });
    const rewardTiles = [makeTile(1, "reward-0", true), makeFaceTile("wild", "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next).toBe(state);
  });

  it("accepts a face reward in Classic", () => {
    const equation = makeEquation(3, 3); // product 9
    const selected = makeTile(9, "tile-selected");
    const state = makeAnsweringState(equation, { mode: "classic", inventory: [], selectedTiles: [selected] });
    const rewardTiles = [makeTile(1, "reward-0", true), makeFaceTile("wild", "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next.inventory.map((tile) => tile.id)).toContain("reward-1");
  });

  it("is a no-op outside the answering phase", () => {
    const equation = makeEquation(3, 3);
    const state = makeFeedbackState(equation);
    const rewardTiles = [makeTile(1, "reward-0", true), makeTile(2, "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next).toBe(state);
  });

  it("is a no-op when the answer slots are not fully filled", () => {
    const equation = makeEquation(2, 5); // product 10, two slots
    const state = makeAnsweringState(equation, { selectedTiles: [makeTile(1, "tile-one")] });
    const rewardTiles = [makeTile(1, "reward-0", true), makeTile(2, "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next).toBe(state);
  });

  it("is a no-op when the constructed answer does not actually match the product, regardless of the declared action", () => {
    const equation = makeEquation(3, 3); // product 9
    const state = makeAnsweringState(equation, {
      inventory: [],
      selectedTiles: [makeTile(5, "tile-five")],
    });
    const rewardTiles = [makeTile(1, "reward-0", true), makeTile(2, "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next).toBe(state);
  });

  it("is a no-op when the reward tile count does not equal selectedTiles.length + 1", () => {
    const equation = makeEquation(3, 3); // product 9
    const state = makeAnsweringState(equation, {
      inventory: [],
      selectedTiles: [makeTile(9, "tile-selected")],
    });
    const rewardTiles = [makeTile(1, "reward-0", true)]; // should be 2

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next).toBe(state);
  });

  it("is a no-op when a reward tile ID collides with a live inventory tile ID", () => {
    const equation = makeEquation(3, 3); // product 9
    const other = makeTile(3, "tile-other");
    const state = makeAnsweringState(equation, {
      inventory: [other],
      selectedTiles: [makeTile(9, "tile-selected")],
    });
    const rewardTiles = [makeTile(1, "tile-other", true), makeTile(2, "reward-1", true)];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next).toBe(state);
  });
});

describe("SUBMIT_INCORRECT", () => {
  it("consumes tiles, resets current streak while preserving longest streak, increments totalRounds, generates no rewards, and captures the incorrect result", () => {
    const equation = makeEquation(7, 8); // product 56
    const selected = [makeTile(7, "tile-a"), makeTile(8, "tile-b")]; // constructs 78
    const other = makeTile(3, "tile-other");
    const state = makeAnsweringState(equation, {
      inventory: [other],
      selectedTiles: selected,
      score: 6,
      currentStreak: 3,
      longestStreak: 5,
      totalRounds: 8,
      round: 9,
    });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next.selectedTiles).toEqual([]);
    expect(next.inventory).toEqual([other]);
    expect(next.score).toBe(6);
    expect(next.currentStreak).toBe(0);
    expect(next.longestStreak).toBe(5);
    expect(next.totalRounds).toBe(9);
    expect(next.round).toBe(next.totalRounds);
    expect(next.phase).toBe("feedback");
    expect(next.lastResult).toMatchObject({
      kind: "incorrect",
      submittedValue: 78,
      correctValue: 56,
      submittedTiles: selected,
      rewardTileIds: [],
    });
    expect(next.inventory).toHaveLength(state.inventory.length);
    // the original arrays passed via overrides must be untouched
    expect(state.selectedTiles).toEqual(selected);
    expect(state.inventory).toEqual([other]);
  });

  it("preserves append order (not sorted order) through the submission path", () => {
    const equation = makeEquation(5, 6); // product 30
    const tileSix = makeTile(6, "tile-six");
    const tileFive = makeTile(5, "tile-five");
    const state = makeAnsweringState(equation, {
      inventory: [],
      selectedTiles: [tileSix, tileFive], // selecting 6 then 5 constructs 65
    });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next.lastResult).toMatchObject({ submittedValue: 65, correctValue: 30 });
  });

  it("collapses a leading zero in the constructed value, so it never accidentally matches a two-digit product", () => {
    const equation = makeEquation(2, 9); // product 18
    const tileZero = makeTile(0, "tile-zero");
    const tileNine = makeTile(9, "tile-nine");
    const state = makeAnsweringState(equation, {
      inventory: [],
      selectedTiles: [tileZero, tileNine], // constructs 9, not "09"
    });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next.lastResult).toMatchObject({ submittedValue: 9, correctValue: 18 });
  });

  it("is accepted even when inventory lacks the tiles needed to construct the correct answer", () => {
    const equation = makeEquation(7, 8); // product 56
    const state = makeAnsweringState(equation, {
      inventory: [], // no tiles left at all, including no 5 or 6 for the correct answer
      selectedTiles: [makeTile(7, "tile-a"), makeTile(8, "tile-b")],
    });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next.phase).toBe("feedback");
  });

  it("is a no-op outside the answering phase", () => {
    const equation = makeEquation(3, 3);
    const state = makeFeedbackState(equation);

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next).toBe(state);
  });

  it("is a no-op when the answer slots are not fully filled", () => {
    const equation = makeEquation(2, 5); // product 10, two slots
    const state = makeAnsweringState(equation, { selectedTiles: [makeTile(1, "tile-one")] });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next).toBe(state);
  });

  it("is a no-op when the constructed answer actually matches the product, regardless of the declared action", () => {
    const equation = makeEquation(3, 3); // product 9
    const state = makeAnsweringState(equation, {
      inventory: [],
      selectedTiles: [makeTile(9, "tile-selected")],
    });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next).toBe(state);
  });
});

describe("TOGGLE_DISCARD", () => {
  // 12 tiles against 10 sockets: excess 2, so a first mark is only a mark.
  const excessTwo = () => {
    const tileA = makeTile(5, "tile-a");
    const tileB = makeTile(5, "tile-b");
    const rest = Array.from({ length: 10 }, (_, index) => makeTile((index % 9) as Digit, `tile-rest-${index}`));
    return { tileA, tileB, rest, state: makeOverflowState(makeEquation(3, 3), { inventory: [tileA, tileB, ...rest] }) };
  };

  it("marks an exact inventory tile ID on first toggle and clears it on second toggle, below the required count", () => {
    const { state, tileA } = excessTwo();

    const marked = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: tileA.id });
    expect(marked.pendingDiscards).toEqual([tileA.id]);
    expect(marked.phase).toBe("overflow");
    expect(marked.inventory).toBe(state.inventory);

    const unmarked = gameReducer(marked, { type: "TOGGLE_DISCARD", tileId: tileA.id });
    expect(unmarked.pendingDiscards).toEqual([]);
  });

  it("completes the discard on the mark that reaches the required count of one", () => {
    const state = makeOverflowState(makeEquation(3, 3)); // excess 1
    const target = state.inventory[3]!;

    const next = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: target.id });

    expect(next.phase).toBe("feedback");
    expect(next.pendingDiscards).toEqual([]);
    expect(next.inventory).toHaveLength(10);
    expect(next.inventory.map((tile) => tile.id)).not.toContain(target.id);
    expect(next.lastResult?.discarded).toBe(true);
  });

  it("completes the discard on the second of two marks, removing both duplicate-digit tiles by exact ID", () => {
    const { state, tileA, tileB } = excessTwo();

    const afterA = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: tileA.id });
    const afterBoth = gameReducer(afterA, { type: "TOGGLE_DISCARD", tileId: tileB.id });

    expect(afterBoth.phase).toBe("feedback");
    expect(afterBoth.inventory.map((tile) => tile.id)).not.toContain(tileA.id);
    expect(afterBoth.inventory.map((tile) => tile.id)).not.toContain(tileB.id);
    expect(afterBoth.inventory).toHaveLength(10);
  });

  it("seats a surviving rail tile in the socket the discard freed, and moves no other tile", () => {
    const seated = Array.from({ length: 10 }, (_, index) => makeTile((index % 9) as Digit, `seat-${index}`));
    const rail = makeTile(7, "rail", true);
    const state = makeOverflowState(makeEquation(3, 3), { inventory: [...seated, rail] });

    const next = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: seated[4]!.id });

    const expected = [...seated];
    expected[4] = rail;
    expect(next.inventory).toEqual(expected);
  });

  it("discarding the rail tile itself leaves the seated tiles untouched", () => {
    const seated = Array.from({ length: 10 }, (_, index) => makeTile((index % 9) as Digit, `seat-${index}`));
    const rail = makeTile(7, "rail", true);
    const state = makeOverflowState(makeEquation(3, 3), { inventory: [...seated, rail] });

    const next = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: rail.id });

    expect(next.inventory).toEqual(seated);
  });

  it("is a no-op for a tile ID not present in inventory", () => {
    const state = makeOverflowState(makeEquation(3, 3));

    const next = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: "missing-tile" });

    expect(next).toBe(state);
  });

  it("is a no-op outside the overflow phase", () => {
    const equation = makeEquation(3, 3);
    const state = makeFeedbackState(equation);
    const tile = state.inventory[0]!;

    const next = gameReducer(state, { type: "TOGGLE_DISCARD", tileId: tile.id });

    expect(next).toBe(state);
  });
});

describe("NEXT_ROUND", () => {
  it("clears new markers, prior result, selection, and pending discards; increments round while totalRounds is unchanged; enters answering when enough tiles remain", () => {
    const priorEquation = makeEquation(3, 3);
    const oldTile = makeTile(1, "tile-old", false);
    const newTile = makeTile(4, "tile-new", true);
    const state = makeFeedbackState(priorEquation, {
      inventory: [oldTile, newTile],
      round: 4,
      totalRounds: 4,
    });
    const nextEquation = makeEquation(2, 3); // product 6, one slot

    const next = gameReducer(state, { type: "NEXT_ROUND", equation: nextEquation });

    expect(next.phase).toBe("answering");
    expect(next.equation).toBe(nextEquation);
    expect(next.inventory).toEqual([oldTile, { ...newTile, isNew: false }]);
    expect(next.inventory[0]).toBe(oldTile); // tiles that were never new keep object identity
    expect(next.lastResult).toBeNull();
    expect(next.selectedTiles).toEqual([]);
    expect(next.pendingDiscards).toEqual([]);
    expect(next.round).toBe(5);
    expect(next.totalRounds).toBe(4);
    // the original inventory array passed via overrides must be untouched
    expect(state.inventory[1]!.isNew).toBe(true);
  });

  it("enters answering when exactly one tile remains and the next product is one digit", () => {
    const state = makeFeedbackState(makeEquation(3, 3), {
      inventory: [makeTile(5, "only-tile")],
    });

    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(3, 3) }); // product 9, one slot

    expect(next.phase).toBe("answering");
  });

  it("enters game over when exactly one tile remains and the next product is two digits, retaining the terminal equation", () => {
    const state = makeFeedbackState(makeEquation(3, 3), {
      inventory: [makeTile(5, "only-tile")],
    });
    const terminalEquation = makeEquation(7, 8); // product 56, two slots

    const next = gameReducer(state, { type: "NEXT_ROUND", equation: terminalEquation });

    expect(next.phase).toBe("gameOver");
    expect(next.equation).toBe(terminalEquation);
    expect(next.round).toBe(next.totalRounds + 1);
  });

  it("enters answering even when the surviving tiles cannot actually construct the next answer", () => {
    // exact-answer constructibility is never checked, only tile count
    const inventory = [makeTile(5, "tile-a"), makeTile(5, "tile-b")];
    const state = makeFeedbackState(makeEquation(3, 3), { inventory });

    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(3, 3) }); // product 9; no '9' tile exists

    expect(next.phase).toBe("answering");
  });

  it("re-sorts the whole rack once, and clears the discarded marker with the result", () => {
    const state = makeFeedbackState(makeEquation(3, 3), {
      inventory: [makeTile(7, "a"), makeTile(2, "b"), makeTile(5, "c")],
    });
    const withMarker: GameState = {
      ...state,
      lastResult: { ...state.lastResult!, discarded: true },
    };

    const next = gameReducer(withMarker, { type: "NEXT_ROUND", equation: makeEquation(2, 3) });

    expect(next.inventory.flatMap(tileDigits)).toEqual([2, 5, 7]);
    expect(next.lastResult).toBeNull();
  });

  it("is a no-op outside the feedback phase (overflow)", () => {
    const state = makeOverflowState(makeEquation(3, 3));

    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(2, 4) });

    expect(next).toBe(state);
  });

  it("is a no-op outside the feedback phase (answering)", () => {
    const state = makeAnsweringState(makeEquation(3, 3));

    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(2, 4) });

    expect(next).toBe(state);
  });
});

describe("RESTART_RUN", () => {
  it("starts a fresh run at round 1 with reset statistics and the action-provided inventory", () => {
    const priorState: GameState = {
      ...makeFeedbackState(makeEquation(7, 8)),
      phase: "gameOver",
      score: 9,
      round: 12,
      totalRounds: 11,
      currentStreak: 0,
      longestStreak: 6,
    };
    const equation = makeEquation(4, 4);
    const inventory = createInitialInventory(sequentialIds("restart"));

    const next = gameReducer(priorState, { type: "RESTART_RUN", equation, inventory });

    expect(next).toEqual({
      phase: "answering",
      mode: "endless",
      equation,
      inventory,
      selectedTiles: [],
      pendingDiscards: [],
      score: 0,
      round: 1,
      totalRounds: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastResult: null,
    });
  });

  it("is a no-op outside the game over phase", () => {
    const state = makeFeedbackState(makeEquation(3, 3));
    const equation = makeEquation(2, 2);
    const inventory = createInitialInventory(sequentialIds("restart"));

    const next = gameReducer(state, { type: "RESTART_RUN", equation, inventory });

    expect(next).toBe(state);
  });
});

// Test-only helper validating every §2.5 reducer invariant against a state.
// Not exported: it exists only to drive the lifecycle walk below.
function assertInvariants(state: GameState): void {
  const {
    phase,
    equation,
    inventory,
    selectedTiles,
    pendingDiscards,
    score,
    round,
    totalRounds,
    currentStreak,
    longestStreak,
    lastResult,
  } = state;

  // equation === null only in title.
  if (phase === "title") {
    expect(equation).toBeNull();
  } else {
    expect(equation).not.toBeNull();
  }

  // Live tile IDs are unique across inventory and selectedTiles, and no
  // live ID is shared between the two collections.
  const liveIds = [...inventory.map((tile) => tile.id), ...selectedTiles.map((tile) => tile.id)];
  expect(new Set(liveIds).size).toBe(liveIds.length);

  // lastResult.submittedTiles is a historical snapshot of consumed tiles: its
  // IDs must never still be live. (lastResult.rewardTileIds intentionally
  // references live reward tiles and is deliberately not asserted against
  // liveIds here — neither collection represents additional ownership.)
  if (lastResult !== null) {
    const liveIdSet = new Set(liveIds);
    for (const tile of lastResult.submittedTiles) {
      expect(liveIdSet.has(tile.id)).toBe(false);
    }
  }

  // selectedTiles.length <= getAnswerLength(equation).
  if (equation !== null) {
    expect(selectedTiles.length).toBeLessThanOrEqual(getAnswerLength(equation));
  }

  // pendingDiscards contains unique IDs that exist in inventory.
  expect(new Set(pendingDiscards).size).toBe(pendingDiscards.length);
  const inventoryIds = new Set(inventory.map((tile) => tile.id));
  for (const id of pendingDiscards) {
    expect(inventoryIds.has(id)).toBe(true);
  }

  // pendingDiscards is non-empty only in overflow.
  if (phase !== "overflow") {
    expect(pendingDiscards).toEqual([]);
  }

  // inventory.length <= getCapacity(mode, totalRounds) when phase is
  // answering, feedback, or gameOver.
  const capacity = getCapacity(state.mode, state.totalRounds);
  if (phase === "answering" || phase === "feedback" || phase === "gameOver") {
    expect(inventory.length).toBeLessThanOrEqual(capacity);
  }

  // inventory.length > getCapacity(mode, totalRounds) when phase is overflow.
  if (phase === "overflow") {
    expect(inventory.length).toBeGreaterThan(capacity);
  }

  // lastResult === null in title and answering.
  if (phase === "title" || phase === "answering") {
    expect(lastResult).toBeNull();
  }

  // lastResult !== null in feedback and overflow.
  if (phase === "feedback" || phase === "overflow") {
    expect(lastResult).not.toBeNull();
  }

  // score <= totalRounds.
  expect(score).toBeLessThanOrEqual(totalRounds);

  // currentStreak <= longestStreak <= score.
  expect(currentStreak).toBeLessThanOrEqual(longestStreak);
  expect(longestStreak).toBeLessThanOrEqual(score);

  // In answering and gameOver, round === totalRounds + 1.
  if (phase === "answering" || phase === "gameOver") {
    expect(round).toBe(totalRounds + 1);
  }

  // In feedback and overflow, round === totalRounds.
  if (phase === "feedback" || phase === "overflow") {
    expect(round).toBe(totalRounds);
  }
}

describe("CLEAR_SELECTION", () => {
  it("returns every selected tile to a sorted inventory", () => {
    const state = makeAnsweringState(makeEquation(4, 5), {
      inventory: [makeTile(1, "a")],
      selectedTiles: [makeTile(3, "b"), makeTile(0, "c")],
    });

    const next = gameReducer(state, { type: "CLEAR_SELECTION" });

    expect(next.selectedTiles).toEqual([]);
    expect(next.inventory.flatMap(tileDigits)).toEqual([0, 1, 3]);
  });

  it("is a no-op when nothing is selected", () => {
    const state = makeAnsweringState(makeEquation(4, 5));
    expect(gameReducer(state, { type: "CLEAR_SELECTION" })).toBe(state);
  });

  it("is a no-op outside answering", () => {
    // A selection, so the empty-selection guard cannot be what rejects it.
    const state = makeFeedbackState(makeEquation(4, 5), { selectedTiles: [makeTile(4, "tile-selected")] });
    expect(gameReducer(state, { type: "CLEAR_SELECTION" })).toBe(state);
  });
});

describe("Classic", () => {
  const classicInventory = () => createInitialInventory(sequentialIds(), CLASSIC_START_CAPACITY);
  const toFloor = (CLASSIC_START_CAPACITY - CLASSIC_FLOOR) * CLASSIC_SEAL_EVERY;

  it("START_RUN carries the mode into the run", () => {
    const next = gameReducer(createTitleState(), {
      type: "START_RUN",
      mode: "classic",
      equation: makeEquation(2, 3),
      inventory: classicInventory(),
    });
    expect(next.mode).toBe("classic");
    expect(next.inventory).toHaveLength(CLASSIC_START_CAPACITY);
  });

  it("RESTART_RUN keeps the mode of the run that ended", () => {
    const state: GameState = {
      ...makeFeedbackState(makeEquation(7, 8)),
      phase: "gameOver",
      mode: "classic",
    };
    const next = gameReducer(state, {
      type: "RESTART_RUN",
      equation: makeEquation(2, 3),
      inventory: classicInventory(),
    });
    expect(next.mode).toBe("classic");
  });

  it("counts the seal made by this submission when checking overflow, correct answer at a full rack", () => {
    // Submission 2 seals a socket: capacity 20 -> 19. A full rack spending two
    // tiles on 4 x 5 = 20 gets three back, 21 tiles against 19 sockets.
    const inventory = classicInventory();
    const two = inventory.find((tile) => tileDigits(tile)[0] === 2)!;
    const zero = inventory.find((tile) => tileDigits(tile)[0] === 0)!;
    const state = makeAnsweringState(makeEquation(4, 5), {
      mode: "classic",
      totalRounds: CLASSIC_SEAL_EVERY - 1,
      round: CLASSIC_SEAL_EVERY,
      inventory: inventory.filter((tile) => tile !== two && tile !== zero),
      selectedTiles: [two, zero],
    });
    const next = gameReducer(state, {
      type: "SUBMIT_CORRECT",
      rewardTiles: [makeTile(1, "r-1"), makeTile(3, "r-3"), makeTile(2, "r-2")],
    });
    expect(next.phase).toBe("overflow");
    expect(getOverflowCount(next)).toBe(2);
    // Both past capacity perch in arrival order, 3 before 2: sorting or
    // reversing the rail would put the 2 first (§1.5 step 7).
    expect(next.inventory.slice(-2).map((tile) => tile.id)).toEqual(["r-3", "r-2"]);
  });

  it("never overflows on an incorrect answer, even on a sealing submission", () => {
    const inventory = classicInventory();
    const nine = inventory.find((tile) => tileDigits(tile)[0] === 9)!;
    const state = makeAnsweringState(makeEquation(2, 3), {
      mode: "classic",
      totalRounds: CLASSIC_SEAL_EVERY - 1,
      round: CLASSIC_SEAL_EVERY,
      inventory: inventory.filter((tile) => tile !== nine),
      selectedTiles: [nine],
    });
    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });
    expect(next.phase).toBe("feedback");
    expect(getOverflowCount(next)).toBe(0);
  });

  it("NEXT_ROUND at the floor ends the run as a win, even with a hand that could answer", () => {
    const state = makeFeedbackState(makeEquation(2, 3), {
      mode: "classic",
      totalRounds: toFloor,
      round: toFloor,
    });
    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(2, 2) });
    expect(next.phase).toBe("gameOver");
    expect(isClassicWin(next)).toBe(true);
  });

  it("NEXT_ROUND at the floor with an empty hand ends the run as a loss", () => {
    const state = makeFeedbackState(makeEquation(2, 3), {
      mode: "classic",
      totalRounds: toFloor,
      round: toFloor,
      inventory: [],
    });
    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(2, 3) });
    expect(next.phase).toBe("gameOver");
    expect(isClassicWin(next)).toBe(false);
  });

  it("NEXT_ROUND above the floor with too few tiles ends the run as a loss", () => {
    const state = makeFeedbackState(makeEquation(2, 3), {
      mode: "classic",
      totalRounds: toFloor - 1,
      round: toFloor - 1,
      inventory: [makeTile(4)],
    });
    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(3, 4) });
    expect(next.phase).toBe("gameOver");
    expect(isClassicWin(next)).toBe(false);
  });

  it("NEXT_ROUND above the floor with enough tiles keeps playing", () => {
    const state = makeFeedbackState(makeEquation(2, 3), {
      mode: "classic",
      totalRounds: toFloor - 1,
      round: toFloor - 1,
    });
    const next = gameReducer(state, { type: "NEXT_ROUND", equation: makeEquation(3, 4) });
    expect(next.phase).toBe("answering");
  });
});

describe("reducer lifecycle invariants (§2.5)", () => {
  it("walks a full legal lifecycle path, asserting every §2.5 invariant after each transition", () => {
    interface Step {
      label: string;
      getAction: (state: GameState) => GameAction;
      expectedPhase: GameState["phase"];
    }

    const steps: Step[] = [
      {
        label: "start the run",
        getAction: () => ({
          type: "START_RUN",
          mode: "endless",
          equation: makeEquation(3, 3), // product 9, one slot
          inventory: createInitialInventory(sequentialIds()),
        }),
        expectedPhase: "answering",
      },
      {
        label: "select the tile that constructs the correct answer",
        getAction: (s) => ({
          type: "SELECT_TILE",
          tileId: s.inventory.find((tile) => tileDigits(tile)[0] === 9)!.id,
        }),
        expectedPhase: "answering",
      },
      {
        label: "submit correct, overflowing capacity by one",
        getAction: () => ({
          type: "SUBMIT_CORRECT",
          rewardTiles: [makeTile(0, "reward-0"), makeTile(1, "reward-1")],
        }),
        expectedPhase: "overflow",
      },
      {
        label: "mark a newly rewarded tile, completing the discard and returning to feedback at capacity",
        getAction: () => ({ type: "TOGGLE_DISCARD", tileId: "reward-0" }),
        expectedPhase: "feedback",
      },
      {
        label: "advance to the next round",
        getAction: () => ({ type: "NEXT_ROUND", equation: makeEquation(3, 3) }), // product 9, one slot
        expectedPhase: "answering",
      },
    ];

    // No tile carries digit 9 after the first round consumed it, so any
    // single-tile submission against product 9 is deterministically
    // incorrect — shrinking the inventory by exactly one tile per cycle
    // without needing to reason about which tile is "safe" to pick.
    const shrinkEquation = makeEquation(3, 3);
    for (let cycle = 1; cycle <= 8; cycle += 1) {
      steps.push(
        {
          label: `shrink cycle ${cycle}: select a tile`,
          getAction: (s) => ({ type: "SELECT_TILE", tileId: s.inventory[0]!.id }),
          expectedPhase: "answering",
        },
        {
          label: `shrink cycle ${cycle}: submit incorrect`,
          getAction: () => ({ type: "SUBMIT_INCORRECT" }),
          expectedPhase: "feedback",
        },
        {
          label: `shrink cycle ${cycle}: advance to the next round`,
          getAction: () => ({ type: "NEXT_ROUND", equation: shrinkEquation }),
          expectedPhase: "answering",
        },
      );
    }

    steps.push(
      {
        label: "select one of the final two tiles",
        getAction: (s) => ({ type: "SELECT_TILE", tileId: s.inventory[0]!.id }),
        expectedPhase: "answering",
      },
      {
        label: "submit incorrect, leaving exactly one tile",
        getAction: () => ({ type: "SUBMIT_INCORRECT" }),
        expectedPhase: "feedback",
      },
      {
        label: "advance with a two-digit equation: one tile cannot fill two slots",
        getAction: () => ({ type: "NEXT_ROUND", equation: makeEquation(7, 8) }), // product 56, two slots
        expectedPhase: "gameOver",
      },
      {
        label: "restart the run",
        getAction: () => ({
          type: "RESTART_RUN",
          equation: makeEquation(2, 3),
          inventory: createInitialInventory(sequentialIds("restart")),
        }),
        expectedPhase: "answering",
      },
    );

    let state: GameState = createTitleState();
    assertInvariants(state);

    for (const step of steps) {
      const next = gameReducer(state, step.getAction(state));
      expect(next.phase, step.label).toBe(step.expectedPhase);
      assertInvariants(next);
      state = next;
    }

    expect(state.round).toBe(1);
    expect(state.totalRounds).toBe(0);
  });
});

describe("Classic lifecycle", () => {
  it("holds every invariant on a run from twenty to the floor, through seals, misses and discards", () => {
    // Every round asks 1 × d for a digit d the hand holds, so a one-tile
    // answer is always possible. Every third submission misses; the rest are
    // correct and rewarded, so a sealing submission overflows by two.
    const ids = sequentialIds("reward");
    const rewardDigits: Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const nextEquation = (s: GameState) => {
      const tile = s.inventory.find((candidate) => (tileDigits(candidate)[0] ?? 0) > 0);
      return makeEquation(1, (tile && tileDigits(tile)[0]) || 9);
    };
    const step = (s: GameState, action: GameAction): GameState => {
      const next = gameReducer(s, action);
      expect(next, action.type).not.toBe(s);
      assertInvariants(next);
      return next;
    };

    let state = step(createTitleState(), {
      type: "START_RUN",
      mode: "classic",
      equation: makeEquation(1, 1),
      inventory: createInitialInventory(sequentialIds(), CLASSIC_START_CAPACITY),
    });
    let sawDoubleDiscard = false;
    while (state.phase === "answering") {
      const product = state.equation!.product;
      const miss = state.round % 3 === 0;
      const tile = state.inventory.find((candidate) => (tileDigits(candidate)[0] === product) !== miss)!;
      state = step(state, { type: "SELECT_TILE", tileId: tile.id });
      if (miss) {
        state = step(state, { type: "SUBMIT_INCORRECT" });
      } else {
        const rewardTiles = Array.from({ length: getRewardCount(1) }, (_, index) =>
          makeTile(rewardDigits[(state.round + index) % rewardDigits.length]!, ids(), true),
        );
        state = step(state, { type: "SUBMIT_CORRECT", rewardTiles });
      }
      if (getOverflowCount(state) >= 2) sawDoubleDiscard = true;
      while (state.phase === "overflow") {
        const unmarked = state.inventory.find((candidate) => !state.pendingDiscards.includes(candidate.id))!;
        state = step(state, { type: "TOGGLE_DISCARD", tileId: unmarked.id });
      }
      state = step(state, { type: "NEXT_ROUND", equation: nextEquation(state) });
    }

    expect(sawDoubleDiscard).toBe(true);
    expect(isClassicWin(state)).toBe(true);
  });
});

describe("face tiles in a submission", () => {
  const equation = makeEquation(7, 9); // product 63
  const classic = { mode: "classic" as const, inventory: [makeTile(1, "tile-spare")] };

  it("accepts SUBMIT_CORRECT when each face holds its slot's digit, recording the product", () => {
    const state = makeAnsweringState(equation, {
      ...classic,
      selectedTiles: [makeFaceTile("even"), makeTile(3)],
    });
    const rewardTiles = [makeTile(2, "r1"), makeTile(4, "r2"), makeTile(6, "r3")];

    const next = gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles });

    expect(next.phase).toBe("feedback");
    expect(next.lastResult).toMatchObject({ kind: "correct", submittedValue: 63 });
    expect(gameReducer(state, { type: "SUBMIT_INCORRECT" })).toBe(state);
  });

  it("takes SUBMIT_INCORRECT when a face misses its slot, with no submitted value", () => {
    const state = makeAnsweringState(equation, {
      ...classic,
      selectedTiles: [makeFaceTile("odd"), makeTile(3)],
    });

    const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });

    expect(next.lastResult).toMatchObject({ kind: "incorrect", submittedValue: null, correctValue: 63 });
    expect(
      gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles: [makeTile(2, "r1"), makeTile(4, "r2"), makeTile(6, "r3")] }),
    ).toBe(state);
  });
});

describe("Riichi", () => {
  const S = RIICHI_STAKE;
  const pot = getRiichiPot;
  const eq = makeEquation(1, 1);
  const spare = (count: number, prefix = "spare") =>
    Array.from({ length: count }, (_, i) => makeTile(((i % 8) + 2) as Digit, `${prefix}-${i}`));
  const rewards = (tag: string) => [makeTile(1, `${tag}-a`), makeTile(2, `${tag}-b`)];
  // Answering 1 x 1 with the spent tile already selected; `held` tiles stay in the hand.
  const answering = (held: number, riichi: Partial<RiichiState>) =>
    makeRiichiState(
      makeAnsweringState(eq, { inventory: spare(held), selectedTiles: [makeTile(1, "one")] }),
      riichi,
    );
  const correct = (state: GameState, tag = "r") =>
    gameReducer(state, { type: "SUBMIT_CORRECT", rewardTiles: rewards(tag) });

  describe("run start", () => {
    const inventory = createInitialInventory(sequentialIds());

    it("starts a Riichi run with a fresh ledger, and an Endless run with none", () => {
      const riichi = gameReducer(createTitleState(), { type: "START_RUN", mode: "riichi", equation: eq, inventory });
      expect(riichi.riichi).toEqual({ points: 0, bestTsumo: 0, ride: null });
      const endless = gameReducer(createTitleState(), { type: "START_RUN", mode: "endless", equation: eq, inventory });
      expect(endless.riichi).toBeUndefined();
    });

    it("restarts with a fresh ledger", () => {
      const over = makeRiichiState(makeGameOverState(eq), { points: 9, bestTsumo: 7, ride: null });
      const next = gameReducer(over, { type: "RESTART_RUN", equation: eq, inventory });
      expect(next.riichi).toEqual({ points: 0, bestTsumo: 0, ride: null });
    });
  });

  describe("DECLARE_RIICHI", () => {
    it("pays the stake and starts a ride, leaving the feedback as it was", () => {
      const state = makeRiichiState(makeFeedbackState(eq), { points: S });
      const next = gameReducer(state, { type: "DECLARE_RIICHI" });
      expect(next.riichi).toEqual({ points: 0, bestTsumo: 0, ride: { answers: 0, pot: 0 } });
      expect(next.phase).toBe("feedback");
      expect(next.inventory).toBe(state.inventory);
      expect(next.lastResult).toBe(state.lastResult);
    });

    it("is refused without the stake and in Endless", () => {
      const poor = makeRiichiState(makeFeedbackState(eq), { points: S - 1 });
      expect(gameReducer(poor, { type: "DECLARE_RIICHI" })).toBe(poor);
      const endless = makeFeedbackState(eq);
      expect(gameReducer(endless, { type: "DECLARE_RIICHI" })).toBe(endless);
    });

    it("declared in overflow, rides on through the discard and offers nothing", () => {
      const state = makeRiichiState(makeOverflowState(eq), { points: S });
      const declared = gameReducer(state, { type: "DECLARE_RIICHI" });
      expect(declared.phase).toBe("overflow");
      expect(declared.inventory).toBe(state.inventory);
      const next = gameReducer(declared, { type: "TOGGLE_DISCARD", tileId: state.inventory[0]!.id });
      expect(next.phase).toBe("feedback");
      expect(next.lastResult?.discarded).toBe(true);
      expect(next.riichi?.ride).toEqual({ answers: 0, pot: 0 });
      expect(canDeclareRiichi(next)).toBe(false);
      expect(canCallTsumo(next)).toBe(false);
    });
  });

  describe("a correct answer", () => {
    it("earns a point and a score outside a ride", () => {
      const next = correct(answering(5, { points: 4 }));
      expect(next.riichi?.points).toBe(5);
      expect(next.score).toBe(1);
      expect(next.riichi?.ride).toBeNull();
    });

    it("grows the pot with each answer of a ride, and earns its point too", () => {
      let state = makeRiichiState(
        makeAnsweringState(eq, { inventory: [...spare(4), makeTile(1, "one-0")] }),
        { points: 0, ride: { answers: 0, pot: 0 } },
      );
      for (let k = 1; k <= 4; k++) {
        const oneId = state.inventory.find((tile) => "digit" in tile && tile.digit === 1)!.id;
        state = gameReducer(state, { type: "SELECT_TILE", tileId: oneId });
        state = correct(state, `r${k}`);
        expect(state.riichi?.ride).toEqual({ answers: k, pot: pot(k) });
        expect(state.riichi?.points).toBe(k);
        state = gameReducer(state, { type: "NEXT_ROUND", equation: eq });
      }
    });

    it("banks the pot and the stake at the ride limit", () => {
      const state = answering(5, { points: 6, ride: { answers: RIICHI_RIDE_LIMIT - 1, pot: pot(RIICHI_RIDE_LIMIT - 1) } });
      const next = correct(state);
      expect(next.riichi).toEqual({
        points: 6 + 1 + pot(RIICHI_RIDE_LIMIT) + S,
        bestTsumo: pot(RIICHI_RIDE_LIMIT),
        ride: null,
      });
      expect(next.lastResult?.banked).toEqual({ pot: pot(RIICHI_RIDE_LIMIT), byLimit: true });
    });

    it("locks the rail tile instead of opening an overflow while riding", () => {
      const state = answering(9, { ride: { answers: 0, pot: 0 } });
      const held = state.inventory;
      const next = correct(state);
      expect(next.phase).toBe("feedback");
      expect(next.inventory).toHaveLength(10);
      expect(next.lastResult?.lockedDiscard).toEqual({ ...rewards("r")[1]!, isNew: true });
      expect(next.inventory.map((tile) => tile.id)).not.toContain("r-b");
      expect(next.lastResult?.discarded).toBeUndefined();
      expect(next.inventory.map((tile) => tile.id).sort()).toEqual([...held.map((tile) => tile.id), "r-a"].sort());
    });

    it("overflows as in Endless outside a ride", () => {
      expect(correct(answering(9, {})).phase).toBe("overflow");
    });

    it("drops exactly the newest arrival, keeping the rest sorted", () => {
      const state = answering(9, { ride: { answers: 0, pot: 0 } });
      const next = correct(state);
      expect(next.inventory).toEqual(sortTiles([...state.inventory, { ...rewards("r")[0]!, isNew: true }]));
    });

    it("locks and banks in one transition on the limit answer", () => {
      const state = answering(9, { ride: { answers: RIICHI_RIDE_LIMIT - 1, pot: pot(RIICHI_RIDE_LIMIT - 1) } });
      const next = correct(state);
      expect(next.phase).toBe("feedback");
      expect(next.lastResult?.lockedDiscard).toEqual({ ...rewards("r")[1]!, isNew: true });
      expect(next.lastResult?.banked).toEqual({ pot: pot(RIICHI_RIDE_LIMIT), byLimit: true });
      expect(next.riichi?.ride).toBeNull();
      expect(canCallTsumo(next)).toBe(false);
    });

    it("never ends the run: two tiles are always left", () => {
      const state = answering(0, { ride: { answers: 0, pot: 0 } });
      const next = gameReducer(correct(state), { type: "NEXT_ROUND", equation: makeEquation(9, 9) });
      expect(next.phase).toBe("answering");
    });
  });

  describe("CALL_TSUMO", () => {
    const riding = (bestTsumo: number) =>
      makeRiichiState(makeFeedbackState(eq), { points: 5, bestTsumo, ride: { answers: 2, pot: pot(2) } });

    it("banks the pot and the stake, and keeps the best Tsumo", () => {
      const next = gameReducer(riding(pot(5)), { type: "CALL_TSUMO" });
      expect(next.riichi).toEqual({ points: 5 + pot(2) + S, bestTsumo: pot(5), ride: null });
      expect(next.lastResult?.banked).toEqual({ pot: pot(2), byLimit: false });
      expect(gameReducer(next, { type: "DECLARE_RIICHI" })).toBe(next);
      expect(gameReducer(next, { type: "NEXT_ROUND", equation: eq }).lastResult).toBeNull();
    });

    it("records a new best Tsumo", () => {
      expect(gameReducer(riding(0), { type: "CALL_TSUMO" }).riichi?.bestTsumo).toBe(pot(2));
    });

    it("is refused with no answers in the ride", () => {
      const state = makeRiichiState(makeFeedbackState(eq), { ride: { answers: 0, pot: 0 } });
      expect(gameReducer(state, { type: "CALL_TSUMO" })).toBe(state);
    });
  });

  describe("a miss", () => {
    it("busts the ride and loses its pot, leaving points as they were", () => {
      const state = makeRiichiState(
        makeAnsweringState(eq, { selectedTiles: [makeTile(2, "two")] }),
        { points: S + 3, ride: { answers: 2, pot: pot(2) } },
      );
      const next = gameReducer(state, { type: "SUBMIT_INCORRECT" });
      expect(next.riichi).toEqual({ points: S + 3, bestTsumo: 0, ride: null });
      expect(next.lastResult?.bust).toEqual({ pot: pot(2) });
      expect(canDeclareRiichi(next)).toBe(true);
    });

    it("busts a ride with no answers for nothing", () => {
      const state = makeRiichiState(
        makeAnsweringState(eq, { selectedTiles: [makeTile(2, "two")] }),
        { ride: { answers: 0, pot: 0 } },
      );
      expect(gameReducer(state, { type: "SUBMIT_INCORRECT" }).lastResult?.bust).toEqual({ pot: 0 });
    });
  });

  it("keeps points equal to score when the player never declares", () => {
    let state = makeRiichiState(
      makeAnsweringState(eq, { inventory: [...spare(4), makeTile(1, "one-0"), makeTile(1, "one-1"), makeTile(1, "one-2")] }),
    );
    const play = (digit: Digit, tag: string) => {
      const id = state.inventory.find((tile) => "digit" in tile && tile.digit === digit)!.id;
      state = gameReducer(state, { type: "SELECT_TILE", tileId: id });
      state = digit === 1 ? correct(state, tag) : gameReducer(state, { type: "SUBMIT_INCORRECT" });
      state = gameReducer(state, { type: "NEXT_ROUND", equation: eq });
    };
    play(1, "a");
    play(1, "b");
    play(2, "miss");
    play(1, "c");
    expect(state.score).toBe(3);
    expect(state.riichi?.points).toBe(3);
  });
});
