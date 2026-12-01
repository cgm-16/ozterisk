// Preview-only: tests the playtest log. T96 deletes this file with the log.
import { describe, expect, it } from "vitest";
import { RIICHI_STAKE } from "../game/balance";
import { getRiichiPot } from "../game/selectors";
import type { Digit, RiichiState, RoundResult } from "../game/types";
import { makeEquation, makeFeedbackState, makeRiichiState, makeTile } from "../test/fixtures";
import { formatPlaytestLog, toPlaytestRecord } from "./playtestLog";

const RACK_DIGITS: Digit[] = [9, 3, 0, 6, 1, 9, 5, 2, 8, 7];
const RACK = RACK_DIGITS.map((digit, index) => makeTile(digit, `r${index}`));

// A Riichi feedback state over a ten-tile rack, as the next equation is drawn.
function feedback(result: Partial<RoundResult>, riichi: Partial<RiichiState> = {}, round = 4) {
  const base = makeFeedbackState(makeEquation(2, 3), { inventory: RACK, round, totalRounds: round });
  const state = makeRiichiState(base, { points: RIICHI_STAKE, ...riichi });
  return { ...state, lastResult: { ...state.lastResult!, ...result } };
}

describe("toPlaytestRecord", () => {
  it("reads the run, round, stake and points, and sorts the rack's digits into one string", () => {
    expect(toPlaytestRecord(feedback({ kind: "incorrect" }), 2)).toEqual({
      run: 2,
      round: 4,
      stake: RIICHI_STAKE,
      rack: "0123567899",
      points: RIICHI_STAKE,
      ride: null,
      event: "miss",
      choice: "pass",
    });
  });

  describe("event", () => {
    it("is correct for a correct answer", () => {
      expect(toPlaytestRecord(feedback({ kind: "correct" }), 1).event).toBe("correct");
    });

    it("is miss for an incorrect answer", () => {
      expect(toPlaytestRecord(feedback({ kind: "incorrect" }), 1).event).toBe("miss");
    });

    it("is bust when the answer busted a ride, even with an empty pot", () => {
      expect(toPlaytestRecord(feedback({ kind: "incorrect", bust: { pot: 0 } }), 1).event).toBe("bust");
    });

    it("is limit when the ride banked itself", () => {
      const state = feedback({ kind: "correct", banked: { pot: getRiichiPot(5), byLimit: true } });
      expect(toPlaytestRecord(state, 1).event).toBe("limit");
    });

    it("is tsumo when the player banked", () => {
      const state = feedback({ kind: "correct", banked: { pot: getRiichiPot(2), byLimit: false } });
      expect(toPlaytestRecord(state, 1).event).toBe("tsumo");
    });
  });

  describe("choice", () => {
    it("is declare for a ride with no answers, reading the rack after the discard", () => {
      const state = feedback({ kind: "correct", discarded: true }, { points: 0, ride: { answers: 0, pot: 0 } });
      expect(toPlaytestRecord(state, 1)).toMatchObject({
        choice: "declare",
        rack: "0123567899",
        points: 0,
        ride: { answers: 0, pot: 0 },
      });
    });

    it("is ride for a ride with answers", () => {
      const ride = { answers: 2, pot: getRiichiPot(2) };
      expect(toPlaytestRecord(feedback({ kind: "correct" }, { ride }), 1)).toMatchObject({ choice: "ride", ride });
    });

    it("is tsumo for a bank by the player", () => {
      const state = feedback({ kind: "correct", banked: { pot: getRiichiPot(2), byLimit: false } });
      expect(toPlaytestRecord(state, 1).choice).toBe("tsumo");
    });

    it("is pass when the call was open and not made", () => {
      expect(toPlaytestRecord(feedback({ kind: "correct" }), 1).choice).toBe("pass");
    });

    it("is pass for an overflow round that discarded without declaring", () => {
      expect(toPlaytestRecord(feedback({ kind: "correct", discarded: true }), 1).choice).toBe("pass");
    });

    it("is none for the same overflow round one point short of the stake", () => {
      const state = feedback({ kind: "correct", discarded: true }, { points: RIICHI_STAKE - 1 });
      expect(toPlaytestRecord(state, 1).choice).toBe("none");
    });

    it("is none when a limit bank ends the ride", () => {
      const state = feedback({ kind: "correct", banked: { pot: getRiichiPot(5), byLimit: true } });
      expect(toPlaytestRecord(state, 1)).toMatchObject({ event: "limit", choice: "none" });
    });
  });
});

describe("formatPlaytestLog", () => {
  it("joins one JSON line per record with a newline", () => {
    const first = toPlaytestRecord(feedback({ kind: "correct" }, {}, 1), 1);
    const second = toPlaytestRecord(feedback({ kind: "incorrect" }, {}, 2), 1);
    expect(formatPlaytestLog([first, second])).toBe(`${JSON.stringify(first)}\n${JSON.stringify(second)}`);
  });
});
