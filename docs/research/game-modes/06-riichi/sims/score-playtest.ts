// Scores Riichi playtest logs against the playtest's drop criteria (spec §6.1).
// One log file per page session. A tester is the file name up to its first dot,
// so alice.jsonl and alice.2.jsonl (the copies after a reload) are one tester,
// read in argument order and never joined line by line. Records are read in file
// order and never sorted. Criteria 3 and 4 come from the observer's notes. Usage, from the repo root:
//   node docs/research/game-modes/_runner/run.mjs docs/research/game-modes/06-riichi/sims/score-playtest.ts <tester-log>...
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { getRiichiGain, getRiichiPot } from "../../../../../src/game/selectors.ts";
import { isRackBlind, qOf, shouldBank } from "./coverage.ts";

type LogRecord = {
  run: number; round: number; stake: number; rack: string; points: number;
  ride: { answers: number; pot: number } | null;
  event: "correct" | "miss" | "bust" | "limit" | "tsumo";
  choice: "declare" | "ride" | "tsumo" | "pass" | "none";
};

// The boundary is exact, with operands whose difference is exact in floating point: a gap of 0.05 drops, a hair over keeps, a negative gap drops.
if (!isRackBlind(0.05, 0) || isRackBlind(0.0500001, 0) || !isRackBlind(0.4, 0.5)) {
  throw new Error("criterion 1's boundary is wrong");
}

const files = process.argv.slice(3);
if (files.length === 0) throw new Error("usage: node run.mjs score-playtest.ts <tester-log>...");

const qOfRack = (rack: string) => {
  const c = new Array(10).fill(0);
  for (const digit of rack) c[Number(digit)]++;
  return qOf(c);
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const f = (x: number) => x.toFixed(3);

// A page session never repeats a line (each carries its own run and round), so a
// repeated line within one file is a copy appended instead of replacing the last.
const readSession = (file: string) => {
  const seen = new Map<string, number>();
  return readFileSync(file, "utf8").split("\n").flatMap((line, index) => {
    if (line.trim() === "") return [];
    const first = seen.get(line);
    if (first !== undefined) {
      console.error(`${file}: line ${index + 1} repeats line ${first}, a copy appended instead of replacing the last one: ${line}`);
      process.exit(1);
    }
    seen.set(line, index + 1);
    return [JSON.parse(line) as LogRecord];
  });
};
const sessionsByTester = new Map<string, LogRecord[][]>();
// A glob sorts fay.2.jsonl before fay.jsonl, which would move the "second bust";
// refuse a session that comes before an earlier one of the same tester.
const lastSession = new Map<string, { file: string; n: number }>();
for (const file of files) {
  const [name, second] = basename(file).split(".") as [string, string];
  const n = /^\d+$/.test(second) ? Number(second) : 0;
  const last = lastSession.get(name);
  if (last && n < last.n) {
    console.error(`${file} comes after ${last.file}, but is an earlier session of ${name}: give ${name}.jsonl, then ${name}.2.jsonl, ${name}.3.jsonl in order`);
    process.exit(1);
  }
  lastSession.set(name, { file, n });
}
for (const file of files) {
  const name = basename(file).split(".")[0]!;
  sessionsByTester.set(name, [...(sessionsByTester.get(name) ?? []), readSession(file)]);
}
const testers = [...sessionsByTester].map(([name, sessions]) => ({ name, sessions, records: sessions.flat() }));
const all = testers.flatMap((t) => t.records);
console.log(`testers ${testers.length} · records ${all.length}`);

// Criterion 1: pooled q at declare against q at pass.
const qAt = (choice: LogRecord["choice"]) => all.filter((r) => r.choice === choice).map((r) => qOfRack(r.rack));
const declareQ = qAt("declare");
const passQ = qAt("pass");
console.log(`declare: ${declareQ.length} records, mean q ${declareQ.length ? f(mean(declareQ)) : "n/a"}`);
console.log(`pass: ${passQ.length} records, mean q ${passQ.length ? f(mean(passQ)) : "n/a"}`);
if (declareQ.length && passQ.length) {
  console.log(`difference ${f(mean(declareQ) - mean(passQ))}`);
  console.log(`criterion 1 (rack-blind): ${isRackBlind(mean(declareQ), mean(passQ)) ? "DROP" : "keep"}`);
} else {
  console.log("criterion 1 (rack-blind): n/a (needs a declare and a pass record)");
}

// Criterion 2: of the testers with at least two busts, most never declare after
// their second. The eligible-only reading drops the testers who had no pass or
// declare record after it, because they had no chance to call again.
const afterSecondBust = testers.flatMap((t) => {
  const busts = t.records.flatMap((r, i) => (r.event === "bust" ? [i] : []));
  if (busts.length < 2) return [];
  // The second bust's own record counts: its choice was made in that bust's feedback.
  const after = t.records.slice(busts[1]);
  return [{
    name: t.name, busts: busts.length,
    declared: after.some((r) => r.choice === "declare"),
    hadChance: after.some((r) => r.choice === "declare" || r.choice === "pass"),
  }];
});
for (const t of afterSecondBust) console.log(`${t.name}: ${t.busts} busts, declared after the second: ${t.declared ? "yes" : "no"}, chance to call after it: ${t.hadChance ? "yes" : "no"}`);
const mostNever = (ts: typeof afterSecondBust) => ts.filter((t) => !t.declared).length * 2 > ts.length;
const verdict = (ts: typeof afterSecondBust, none: string) => (ts.length === 0 ? none : mostNever(ts) ? "DROP" : "keep");
console.log(`criterion 2 (busts end the call): ${verdict(afterSecondBust, "n/a (no tester with two busts)")}`);
const eligible = afterSecondBust.filter((t) => t.hadChance);
console.log(`criterion 2, eligible only (pending Ori's ruling): ${verdict(eligible, "n/a (no eligible tester)")}`);
console.log(`excluded for no chance to call after the second bust: ${afterSecondBust.length - eligible.length} of ${afterSecondBust.length}`);

// For reading. A bank leaves ride null, so the banked ride's answers are the
// previous round's answers plus one, found in file order.
const banked: number[] = [];
let ridesChecked = 0;
let disagreements = 0;
for (const session of testers.flatMap((t) => t.sessions)) {
  session.forEach((r, i) => {
    let answers: number | null = null;
    let pot = 0;
    if (r.choice === "ride" && r.ride) ({ answers, pot } = r.ride);
    if (r.event === "tsumo" || r.event === "limit") {
      const before = session[i - 1];
      if (before?.run === r.run && before.round === r.round - 1 && before.ride) {
        answers = before.ride.answers + 1;
        pot = getRiichiPot(answers, r.stake);
        banked.push(answers);
      }
    }
    if (answers === null || (r.choice !== "ride" && r.choice !== "tsumo")) return;
    const bankHere = shouldBank(qOfRack(r.rack), pot, r.stake, getRiichiGain(answers + 1, r.stake), 1);
    ridesChecked++;
    if (bankHere !== (r.choice === "tsumo")) disagreements++;
  });
}
console.log(`mean answers per banked ride: ${banked.length ? f(mean(banked)) : "n/a"} over ${banked.length} rides`);
console.log(`ride or tsumo choices against the bank rule at m = 1: ${disagreements} of ${ridesChecked}`);
