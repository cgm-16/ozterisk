// Coverage by digit presence and the bot's bank rule, shared by riichi-sim.ts
// and score-playtest.ts. Research code: no app file imports it.
import { KIND_EQUATION_RATE } from "../../../../../src/game/balance.ts";
import type { Tile } from "../../../../../src/game/types.ts";

// No product of 1-9 pairs repeats a digit, so a digit-presence mask is enough.
export const PRODUCTS: number[] = [];
for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) PRODUCTS.push(a * b);
export const PMASK = PRODUCTS.map((p) => [...String(p)].reduce((m, ch) => m | (1 << Number(ch)), 0));
export const COVER = new Int32Array(1024);
for (let m = 0; m < 1024; m++) COVER[m] = PMASK.filter((pm) => (pm & m) === pm).length;
export const WEIGHT = Array.from({ length: 10 }, (_, d) => PMASK.filter((pm) => pm & (1 << d)).length);
export const MISS_COST = PRODUCTS.reduce((s, p) => s + String(p).length, 0) / PRODUCTS.length;
export const CLIFF = MISS_COST / (1 + MISS_COST);

export const digitOf = (t: Tile) => ("digit" in t ? t.digit : -1);
export function counts(tiles: readonly Tile[]) {
  const c = new Array(10).fill(0);
  for (const t of tiles) c[digitOf(t)]++;
  return c;
}
export const maskOf = (c: number[]) => c.reduce((m, n, d) => (n > 0 ? m | (1 << d) : m), 0);
export const distinct = (c: number[]) => c.filter((n) => n > 0).length;
// P(next equation is buildable) under the shipped kind bias (generateKindEquation).
export function qOf(c: number[]) {
  const cov = COVER[maskOf(c)];
  return cov === 0 ? 0 : KIND_EQUATION_RATE + (1 - KIND_EQUATION_RATE) * (cov / 45);
}
// Whether the bot banks: its chance of losing the pot (1 - q) outweighs what
// the next answer would add, scaled by the caution m.
export const shouldBank = (q: number, pot: number, stake: number, nextGain: number, m: number) =>
  (1 - q) * (pot + stake) > m * q * nextGain;
// Criterion 1 drops the mode when declaring is within 0.05 of passing, or worse.
export const isRackBlind = (declareQ: number, passQ: number) => declareQ - passQ <= 0.05;
