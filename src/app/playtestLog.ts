// Preview-only: the playtest log's record shape and its text. T96 deletes it.
import { RIICHI_STAKE } from "../game/balance";
import { canDeclareRiichi } from "../game/selectors";
import type { GameState, RiichiRide } from "../game/types";

export type PlaytestEvent = "correct" | "miss" | "bust" | "limit" | "tsumo";
export type PlaytestChoice = "declare" | "ride" | "tsumo" | "pass" | "none";

export interface PlaytestRecord {
  run: number;
  round: number;
  stake: number;
  /** The rack's digits, sorted, as one string: "0123567899". */
  rack: string;
  points: number;
  ride: RiichiRide | null;
  event: PlaytestEvent;
  choice: PlaytestChoice;
}

/** The record for a Riichi feedback state, read as the next equation is drawn. */
export function toPlaytestRecord(state: GameState, run: number): PlaytestRecord {
  const { riichi, lastResult } = state;
  if (!riichi || !lastResult) throw new Error("A playtest record needs a Riichi feedback state");
  const { points, ride } = riichi;
  const { banked, bust } = lastResult;

  const event: PlaytestEvent = bust
    ? "bust"
    : banked?.byLimit
      ? "limit"
      : banked
        ? "tsumo"
        : lastResult.kind === "correct"
          ? "correct"
          : "miss";

  // The feedback after an overflow discard advances on its own, where
  // canDeclareRiichi is false, so a discard with the stake in hand counts as a
  // declined call: the call was offered in that overflow.
  const choice: PlaytestChoice =
    banked && !banked.byLimit
      ? "tsumo"
      : ride?.answers === 0
        ? "declare"
        : ride
          ? "ride"
          : canDeclareRiichi(state) || (lastResult.discarded && points >= RIICHI_STAKE)
            ? "pass"
            : "none";

  const rack = state.inventory
    .flatMap((tile) => ("digit" in tile ? [tile.digit] : []))
    .sort((a, b) => a - b)
    .join("");

  return {
    run,
    round: state.round,
    stake: RIICHI_STAKE,
    rack,
    points,
    ride: ride && { answers: ride.answers, pot: ride.pot },
    event,
    choice,
  };
}

/** JSON lines, one record per line, in round order. */
export function formatPlaytestLog(records: readonly PlaytestRecord[]): string {
  return records.map((record) => JSON.stringify(record)).join("\n");
}
