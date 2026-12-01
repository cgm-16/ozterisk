// Replays a riichi-sim `trace` file on the shipped Riichi reducer and compares
// the points after every round. Usage, from the repo root:
//   node docs/research/game-modes/_runner/run.mjs docs/research/game-modes/06-riichi/sims/replay-trace.ts <trace.jsonl>
import { readFileSync } from "node:fs";
import { gameReducer } from "../../../../../src/game/gameReducer.ts";
import { createTitleState } from "../../../../../src/game/factories.ts";
import type { Digit, Equation, GameAction, GameState, Tile } from "../../../../../src/game/types.ts";

type TileLine = { id: string; digit: Digit };
type Line =
  | { run: number; t: "start"; inventory: TileLine[]; equation: Equation }
  | {
      run: number; t: "round"; round: number; picked: string[]; right: boolean; rewards: TileLine[];
      discard: string | null; decision: "declare" | "bank" | "limit" | "none"; next: Equation; points: number;
    };

const file = process.argv[3];
if (!file) throw new Error("usage: node run.mjs replay-trace.ts <trace.jsonl>");
const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Line);

const asTile = ({ id, digit }: TileLine): Tile => ({ id, digit, isNew: false });
const tally = { runs: 0, rounds: 0, mismatches: 0, limitBanks: 0, tsumos: 0, busts: 0, lockDrops: 0 };
const mismatch = (run: number, round: number, what: string) => {
  tally.mismatches++;
  console.log(`MISMATCH run ${run} round ${round}: ${what}`);
};

let state: GameState = createTitleState();
let broken = false; // a run whose replay diverged is skipped to its next start
for (const line of lines) {
  if (line.t === "start") {
    tally.runs++;
    broken = false;
    state = gameReducer(createTitleState(), {
      type: "START_RUN", mode: "riichi", equation: line.equation, inventory: line.inventory.map(asTile),
    });
    continue;
  }
  if (broken) continue;
  tally.rounds++;
  const send = (action: GameAction) => (state = gameReducer(state, action));
  if (state.phase !== "answering") {
    mismatch(line.run, line.round, `phase ${state.phase}, expected answering`);
    broken = true;
    continue;
  }
  const rode = state.riichi?.ride != null;
  for (const tileId of line.picked) send({ type: "SELECT_TILE", tileId });
  send(line.right ? { type: "SUBMIT_CORRECT", rewardTiles: line.rewards.map(asTile) } : { type: "SUBMIT_INCORRECT" });
  if (state.phase === "overflow") {
    if (rode) mismatch(line.run, line.round, "ride opened an overflow");
    if (line.decision === "declare") send({ type: "DECLARE_RIICHI" });
    send({ type: "TOGGLE_DISCARD", tileId: line.discard! });
  } else {
    if (rode && line.discard !== null) tally.lockDrops++;
    if (rode && state.lastResult?.lockedDiscard?.id !== (line.discard ?? undefined)) {
      mismatch(line.run, line.round, "lock dropped a different tile, or one the trace did not");
    }
    if (line.decision === "declare") send({ type: "DECLARE_RIICHI" });
    if (line.decision === "bank") {
      tally.tsumos++;
      send({ type: "CALL_TSUMO" });
    }
    if (line.decision === "limit") {
      tally.limitBanks++;
      if (!state.lastResult?.banked?.byLimit) mismatch(line.run, line.round, "limit did not bank");
    }
  }
  if (state.lastResult?.bust) tally.busts++;
  if (state.riichi?.points !== line.points) {
    mismatch(line.run, line.round, `points ${state.riichi?.points}, trace ${line.points}`);
  }
  send({ type: "NEXT_ROUND", equation: line.next });
}

console.log(`runs ${tally.runs} · rounds ${tally.rounds} · mismatches ${tally.mismatches}`);
console.log(`limit banks ${tally.limitBanks} · tsumo ${tally.tsumos} · busts ${tally.busts} · lock drops ${tally.lockDrops}`);
