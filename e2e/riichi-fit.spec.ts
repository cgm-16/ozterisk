import { test, expect, type Locator, type Page } from "@playwright/test";
import { RIICHI_STAKE } from "../src/game/balance.js";
import { START_LABEL, type Locale } from "./labels.js";

/* Riichi's phone layout gate (spec §8 and §9.1): the strip adds a row above an
   Endless screen that was already full, so it has to fit before anything is
   built on top of it. Geometry only, as product.md §1.17 permits: that the
   feedback scroll happens is the RTL suite's, and this measures what it
   brings on screen.
 *
 * 393 × 660 is the phone the gate is set at, and 375 × 660 the narrow one.
 * Every reading is printed with its conditions, because a reading taken in
 * the wrong state reports clean (docs/journal/journal-2026-09-15.md).
 */
const VIEWPORTS = [
  { width: 393, height: 660 },
  { width: 375, height: 660 },
] as const;
const LOCALES = ["en", "ko"] as const;

// Gallery entries, by label (src/gallery/states.tsx).
const ANSWERING = "Riichi — answering, not declared";
const ANSWERING_RIDE = "Riichi — answering in a ride";
const FEEDBACK = ["Riichi — feedback, Riichi offered", "Riichi — feedback, Tsumo offered"] as const;
const OVERFLOW = "Riichi — overflow, Riichi offered";

interface Viewport {
  width: number;
  height: number;
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
}

async function load(page: Page, path: string, locale: Locale, viewport: Viewport): Promise<void> {
  await page.addInitScript((lang) => window.localStorage.setItem("one-zero.language", lang), locale);
  await page.setViewportSize(viewport);
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  // A locale that failed to load renders as the other one, and reads clean.
  expect(await page.evaluate(() => document.documentElement.lang), "active locale").toBe(locale);
}

/** Ori's M8 ruling (2026-10-19): a no-page-scroll reading comes from the app,
    since on a phone the gallery stacks its picker above the stage. */
async function readAnswering(page: Page, locale: Locale, viewport: Viewport) {
  await load(page, "/", locale, viewport);
  await page.getByRole("button", { name: /^(Riichi|리치)/ }).click();
  await page.getByRole("button", { name: START_LABEL[locale], exact: true }).click();
  await expect(page.getByRole("img", { name: /^(Riichi|리치):/ })).toBeVisible();
  await settle(page);
  return page.evaluate(() => {
    const only = (selector: string) => {
      const found = document.querySelectorAll(selector);
      if (found.length !== 1) throw new Error(`${selector} matched ${found.length} elements`);
      return found[0]!.getBoundingClientRect();
    };
    return {
      innerWidth,
      innerHeight,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      // On the page, not in the window: clicking Start can leave the page
      // scrolled wherever the game screen is taller than the window.
      rackBottom: only('[class*="inventory"]').bottom + window.scrollY,
      tileWidth: document.querySelector("[data-tile]")!.getBoundingClientRect().width,
    };
  });
}

/** Shows one gallery entry and reads the Riichi screen on its stage. A part
    that is absent reads as null; one matched twice is an error. */
async function readEntry(page: Page, label: string) {
  await page.locator("nav ul").getByRole("button", { name: label, exact: true }).click();
  await settle(page);
  return page.evaluate(() => {
    const stage = document.querySelector('div[class*="stage"]');
    if (!stage) throw new Error("no gallery stage");
    const box = (selector: string) => {
      const found = stage.querySelectorAll(selector);
      if (found.length > 1) throw new Error(`${selector} matched ${found.length} elements`);
      return found[0]?.getBoundingClientRect() ?? null;
    };
    const strip = [...stage.querySelectorAll('[role="img"]')].find((el) =>
      /^(Riichi|리치):/.test(el.getAttribute("aria-label") ?? ""),
    );
    const rack = box('[class*="inventory"]');
    if (!strip || !rack) throw new Error("no Riichi strip or rack on the stage");
    return {
      innerHeight,
      stripHeight: strip.getBoundingClientRect().height,
      tileWidth: stage.querySelector("[data-tile]")!.getBoundingClientRect().width,
      rackBottom: rack.bottom,
      actionsTop: box('[class*="actions"]')?.top ?? null,
      controlsTop: box('[class*="controls"]')?.top ?? null,
    };
  });
}

function report(line: string): void {
  console.log(`[riichi-fit] ${line}`);
}

for (const viewport of VIEWPORTS) {
  for (const locale of LOCALES) {
    test(`Riichi fits ${viewport.width} × ${viewport.height} in ${locale}`, async ({ page }) => {
      const at = `${locale} ${viewport.width} × ${viewport.height}`;
      const app = await readAnswering(page, locale, viewport);
      report(
        `${at} answering from /: scrollHeight ${app.scrollHeight}, innerHeight ${app.innerHeight}, ` +
          `rack bottom ${app.rackBottom}, tile ${app.tileWidth}, clientWidth ${app.clientWidth}`,
      );
      expect(app.innerWidth, "viewport width").toBe(viewport.width);
      expect(app.innerHeight, "viewport height").toBe(viewport.height);
      expect(app.tileWidth, "a tile was measured").toBeGreaterThan(0);
      expect(app.scrollHeight, "no page scroll while answering").toBeLessThanOrEqual(app.innerHeight);
      expect(app.rackBottom, "the rack's bottom on screen").toBeLessThanOrEqual(app.innerHeight);

      await load(page, "/gallery.html", locale, viewport);

      const idle = await readEntry(page, ANSWERING);
      const riding = await readEntry(page, ANSWERING_RIDE);
      report(`${at} strip height: not declared ${idle.stripHeight}, riding ${riding.stripHeight}`);
      for (const [label, reading] of [[ANSWERING, idle], [ANSWERING_RIDE, riding]] as const) {
        expect(reading.tileWidth, `${label}: tile width against the app's`).toBe(app.tileWidth);
      }
      expect(Math.abs(idle.stripHeight - riding.stripHeight), "the strip's height when riding").toBeLessThanOrEqual(0.5);

      for (const label of FEEDBACK) {
        const reading = await readEntry(page, label);
        expect(reading.actionsTop, `${label}: an actions row`).not.toBeNull();
        const span = reading.rackBottom - reading.actionsTop!;
        report(`${at} ${label}: span ${span} (actions top ${reading.actionsTop}, rack bottom ${reading.rackBottom}), innerHeight ${reading.innerHeight}`);
        expect(reading.tileWidth, `${label}: tile width against the app's`).toBe(app.tileWidth);
        expect(span, `${label}: span from the actions to the rack's bottom`).toBeLessThanOrEqual(reading.innerHeight);
      }

      // A reading, not a gate (T92): the overflow's controls stand above the
      // rail and the rack, and the discard scroll brings the rack's bottom in.
      const overflow = await readEntry(page, OVERFLOW);
      expect(overflow.controlsTop, "overflow controls").not.toBeNull();
      expect(overflow.tileWidth, `${OVERFLOW}: tile width against the app's`).toBe(app.tileWidth);
      report(`${at} ${OVERFLOW}: span ${overflow.rackBottom - overflow.controlsTop!} (not asserted)`);
    });
  }
}

/* The instrument has to be able to fail. Too short a window must read a page
   scroll while answering. */
test("the answering reading fails at 393 × 400", async ({ page }) => {
  const app = await readAnswering(page, "en", { width: 393, height: 400 });
  report(`en 393 × 400 answering: scrollHeight ${app.scrollHeight}, innerHeight ${app.innerHeight}, rack bottom ${app.rackBottom}`);
  expect(app.scrollHeight).toBeGreaterThan(app.innerHeight);
  expect(app.rackBottom).toBeGreaterThan(app.innerHeight);
});

/* The span does not depend on the window's height. At 196px, it fails at
   393 × 100 with a clear margin. */
test("the feedback span reading fails at 393 × 100", async ({ page }) => {
  await load(page, "/gallery.html", "en", { width: 393, height: 100 });
  for (const label of FEEDBACK) {
    const reading = await readEntry(page, label);
    expect(reading.actionsTop, `${label}: an actions row`).not.toBeNull();
    const span = reading.rackBottom - reading.actionsTop!;
    report(`en 393 × 100 ${label}: span ${span}, innerHeight ${reading.innerHeight}`);
    expect(span, `${label}: span against the window`).toBeGreaterThan(reading.innerHeight);
  }
});

/* A call once made keeps its place (Ori's ruling on T92), so pressing one
   moves nothing the next tap aims at: in the overflow the rack, where the
   discard is marked next, and in feedback Next Round. Read in the app, where a
   press reaches the reducer. The page's Math.random is replaced by a seeded
   sequence, on the test side only, so every run deals the same equations and
   rewards and presses the same calls. The run answers what the rack can spell,
   and submits a wrong answer otherwise, until it has pressed a call in each;
   it has to earn RIICHI_STAKE points first, so its bound grows with the stake.
   Wrong answers and discards spend duplicates first, keeping the hand able to
   spell as many products as it can. A bust after the first declaration can
   leave too few points to call again, so a run that ends plays again, still on
   the same seeded sequence. */
const SUBMIT: Record<Locale, string> = { en: "Submit", ko: "제출" };
const NEXT_ROUND: Record<Locale, string> = { en: "Next Round", ko: "다음 라운드" };
const PLAY_AGAIN: Record<Locale, string> = { en: "Play Again", ko: "다시 하기" };
const SEED = 20261201;
const RIICHI_CALL = /^(Riichi|리치) · /;
const TSUMO_CALL = /^(Tsumo|쯔모) · /;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function boxOf(locator: Locator): Promise<Box> {
  return locator.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });
}

const ROUND_LIMIT = 10 * (RIICHI_STAKE + 1);

const count = (digits: readonly string[], digit: string) => digits.filter((d) => d === digit).length;

/** The rack's digits, seated and perched. */
async function heldDigits(page: Page): Promise<string[]> {
  return (await page.locator("[data-tile], [data-rail]").allTextContents()).filter(Boolean);
}

/** `n` digits to give up, one copy of the commonest digit at a time. */
function spare(held: readonly string[], n: number): string {
  const left = [...held];
  let spent = "";
  while (spent.length < n) {
    const commonest = left.reduce((best, digit) => (count(left, digit) > count(left, best) ? digit : best));
    spent += commonest;
    left.splice(left.indexOf(commonest), 1);
  }
  return spent;
}

async function answer(page: Page, locale: Locale): Promise<void> {
  const equation = await page.getByText(/^\d+ × \d+ =$/).textContent();
  const [left, right] = equation!.match(/\d+/g)!.map(Number);
  const product = String(left! * right!);
  const held = await heldDigits(page);
  const spellable = [...product].every((digit) => count(held, digit) >= count([...product], digit));
  for (const key of spellable ? product : spare(held, product.length)) await page.keyboard.press(key);
  await page.getByRole("button", { name: SUBMIT[locale], exact: true }).click();
  await settle(page);
}

/** mulberry32: a small seeded generator, installed before the app loads. */
async function seedRandom(page: Page, seed: number): Promise<void> {
  await page.addInitScript((start) => {
    let state = start >>> 0;
    Math.random = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, seed);
}

async function pressCalls(page: Page, locale: Locale) {
  const submit = page.getByRole("button", { name: SUBMIT[locale], exact: true });
  const next = page.getByRole("button", { name: NEXT_ROUND[locale], exact: true });
  const playAgain = page.getByRole("button", { name: PLAY_AGAIN[locale], exact: true });
  const riichi = page.getByRole("button", { name: RIICHI_CALL });
  const tsumo = page.getByRole("button", { name: TSUMO_CALL });
  const rack = page.locator('[class*="inventory"]');
  let overflow: { round: number; before: number; after: number } | undefined;
  let feedback: { round: number; call: string; before: Box; after: Box } | undefined;
  for (let round = 1; round <= ROUND_LIMIT && !(overflow && feedback); round++) {
    if (await playAgain.isVisible()) await playAgain.click();
    await expect(submit, `round ${round} is being answered`).toBeVisible();
    await answer(page, locale);
    if ((await page.locator('[class*="controls"]').count()) > 0) {
      if (!overflow && (await riichi.count()) > 0) {
        const before = (await boxOf(rack)).y;
        await riichi.click();
        await settle(page);
        overflow = { round, before, after: (await boxOf(rack)).y };
      }
      await page.keyboard.press(spare(await heldDigits(page), 1));
      continue;
    }
    const call = (await tsumo.count()) > 0 ? tsumo : (await riichi.count()) > 0 ? riichi : null;
    if (call && !feedback) {
      const label = (await call.textContent()) ?? "";
      const before = await boxOf(next);
      await call.click();
      await settle(page);
      feedback = { round, call: label, before, after: await boxOf(next) };
    }
    await next.click();
  }
  return { overflow, feedback };
}

for (const viewport of VIEWPORTS) {
  for (const locale of LOCALES) {
    test(`a Riichi press moves nothing at ${viewport.width} × ${viewport.height} in ${locale}`, async ({ page }) => {
      const at = `${locale} ${viewport.width} × ${viewport.height}`;
      await seedRandom(page, SEED);
      // A dozen rounds of moments to sit through otherwise; what is read is the
      // layout at rest, which motion does not change.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await load(page, "/", locale, viewport);
      await page.getByRole("button", { name: /^(Riichi|리치)/ }).click();
      await page.getByRole("button", { name: START_LABEL[locale], exact: true }).click();
      const { overflow, feedback } = await pressCalls(page, locale);

      expect(overflow, "a Riichi press in an overflow").toBeDefined();
      report(`${at} overflow, round ${overflow!.round}: rack top ${overflow!.before} before Riichi, ${overflow!.after} after`);
      expect(Math.abs(overflow!.after - overflow!.before), "the rack's on-screen top across the press").toBeLessThanOrEqual(1);

      expect(feedback, "a call pressed in feedback").toBeDefined();
      report(`${at} feedback, round ${feedback!.round}, ${feedback!.call}: Next Round ${JSON.stringify(feedback!.before)} before, ${JSON.stringify(feedback!.after)} after`);
      expect(feedback!.after, "Next Round's box across the press").toEqual(feedback!.before);
    });
  }
}
