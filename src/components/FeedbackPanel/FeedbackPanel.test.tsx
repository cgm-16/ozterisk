import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RIICHI_RIDE_LIMIT, RIICHI_STAKE } from "../../game/balance";
import { getRiichiPot } from "../../game/selectors";
import type { Digit, Language, RoundResult, Tile as TileModel } from "../../game/types";
import { I18nProvider } from "../../i18n/I18nContext";
import { FeedbackPanel } from "./FeedbackPanel";
import styles from "./FeedbackPanel.module.css";

const tile = (digit: Digit, id: string): TileModel => ({
  id,
  digit,
  isNew: false,
});

const correct: RoundResult = {
  kind: "correct",
  submittedValue: 12,
  correctValue: 12,
  submittedTiles: [tile(1, "a"), tile(2, "b")],
  rewardTileIds: ["r1", "r2"],
};

const incorrect: RoundResult = {
  ...correct,
  kind: "incorrect",
  submittedValue: 21,
  rewardTileIds: [],
};

/** Renders a feedback result in the requested locale for focused assertions. */
function renderPanel(
  result: RoundResult,
  rewardTiles: readonly TileModel[] = [],
  language: Language = "en",
  tsumoOffered = false,
) {
  return render(
    <I18nProvider initialLanguage={language}>
      <FeedbackPanel result={result} rewardTiles={rewardTiles} tsumoOffered={tsumoOffered} />
    </I18nProvider>,
  );
}

describe("FeedbackPanel", () => {
  describe("face tiles in the submitted answer (§1.14)", () => {
    const withFace = (
      face: "odd" | "low" | "high",
      kind: RoundResult["kind"],
      correctValue: number,
      submittedValue: number | null,
    ): RoundResult => ({
      kind,
      submittedValue,
      correctValue,
      submittedTiles: [{ id: "f", face, isNew: false }, tile(3, "b")],
      rewardTileIds: [],
    });

    it("states the product a correct face answer counted as", () => {
      renderPanel(withFace("high", "correct", 53, 53));
      expect(screen.getByText("Your answer: 53")).toBeInTheDocument();
    });

    it.each([
      ["odd", "O·3"],
      ["low", "0–4·3"],
    ] as const)("engraves a missed %s face, joining the slots with a middle dot", (face, engraved) => {
      renderPanel(withFace(face, "incorrect", 63, null));
      expect(screen.getByText(`Your answer: ${engraved}`)).toBeInTheDocument();
      expect(screen.getByText("Correct answer: 63")).toBeInTheDocument();
    });

    it("engraves the same way in Korean", () => {
      renderPanel(withFace("odd", "incorrect", 63, null), [], "ko");
      expect(screen.getByText("제출한 답: O·3")).toBeInTheDocument();
    });

    it("prints an all-digit miss as its number, with no dot", () => {
      renderPanel(incorrect);
      expect(screen.getByText("Your answer: 21")).toBeInTheDocument();
      expect(screen.getByRole("status")).not.toHaveTextContent("·");
    });
  });

  it("states the outcome in words, not only in color", () => {
    renderPanel(incorrect);
    expect(screen.getByRole("status")).toHaveTextContent("Incorrect");
  });

  it("shows what was submitted and what was right on an incorrect answer", () => {
    renderPanel(incorrect);
    expect(screen.getByText("Your answer: 21")).toBeInTheDocument();
    expect(screen.getByText("Correct answer: 12")).toBeInTheDocument();
  });

  // result.rewards already states the count; a caption under each tile said
  // the same thing a second time (#142).
  it("shows each reward tile without a caption of its own", () => {
    renderPanel(correct, [tile(4, "r1"), tile(7, "r2")]);
    expect(screen.getByRole("status").querySelectorAll("li")).toHaveLength(2);
    expect(screen.queryByText("New tile")).not.toBeInTheDocument();
  });

  // On a correct answer the answer slots carry no accessible name (§95 —
  // `Tile`'s roleless form drops `label`), so the status region is the only
  // place the submitted value is stated.
  it("states the submitted value on a correct answer, in both locales", () => {
    renderPanel(correct, [tile(4, "r1"), tile(7, "r2")]);
    // A CSS Modules key that does not exist renders class="undefined" and
    // reports no error, so the line's own class is asserted alongside its text.
    expect(screen.getByText("Your answer: 12")).toHaveClass(styles.submitted);

    renderPanel(correct, [tile(4, "r1"), tile(7, "r2")], "ko");
    expect(screen.getByText("제출한 답: 12")).toBeInTheDocument();
  });

  // §1.14 requires `result.rewards`, and the panel is role="status" with
  // aria-live="polite": one badge per tile announced "New tile" once per
  // arrival, where the specified string states the count once.
  it("summarises the arrivals once, inside the live region, in both locales", () => {
    const { unmount } = renderPanel(correct, [tile(4, "r1"), tile(7, "r2")]);
    // A CSS Modules key that does not exist renders class="undefined" and
    // reports no error, so the line's own class is asserted alongside its text.
    expect(within(screen.getByRole("status")).getByText("Received 2 tiles")).toHaveClass(
      styles.rewardSummary,
    );
    unmount();

    renderPanel(correct, [tile(4, "r1"), tile(7, "r2")], "ko");
    expect(screen.getByText("타일 2개 획득")).toBeInTheDocument();
  });

  // The tiles stay on screen and leave the accessibility tree: the summary
  // above states the count, and TileInventory renders the same arrivals in
  // every phase with "Digit N, New tile" as their accessible names, so the
  // digits are still reachable rather than dropped.
  it("leaves the reward list out of the live region", () => {
    renderPanel(correct, [tile(4, "r1"), tile(7, "r2")]);
    expect(within(screen.getByRole("status")).queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByRole("status").querySelectorAll("li")).toHaveLength(2);
  });

  // A correct result rather than an incorrect one: the incorrect branch renders
  // no rewards block at all, so it exercises the branch and not the count.
  it("states no summary when a correct round granted nothing", () => {
    renderPanel(correct, []);
    expect(screen.queryByText(/^Received/)).not.toBeInTheDocument();
  });

  // The verdict's color comes from a class derived from the same `kind` the
  // headline is rendered from. A CSS Modules key that does not exist renders
  // `class="undefined"` and reports no error, so both halves are asserted: the
  // branch class is applied, and it resolved to a real value.
  it("carries a branch class rather than keying color off a sibling element", () => {
    const { unmount } = renderPanel(correct, [tile(4, "r1")]);
    const passed = screen.getByRole("status");
    expect(passed).toHaveClass(styles.correct);
    expect(passed.className).not.toMatch(/undefined/);
    unmount();

    renderPanel(incorrect);
    const failed = screen.getByRole("status");
    expect(failed).toHaveClass(styles.incorrect);
    expect(failed).not.toHaveClass(styles.correct);
    expect(failed.className).not.toMatch(/undefined/);
  });
});

// Riichi's lines (spec §7.1): what the round did to the pot, in the live region
// after the verdict. Every amount is read off the dials.
describe("FeedbackPanel's Riichi lines", () => {
  const limitPot = getRiichiPot(RIICHI_RIDE_LIMIT);
  const lines = {
    en: {
      bust: (pot: number) => `Bust: the pot of ${pot} and your stick are lost.`,
      bustEmpty: "Bust: your stick is lost.",
      tsumo: (amount: number) => `Tsumo: banked ${amount}.`,
      limit: (amount: number) => `The pot is full: banked ${amount}.`,
      locked: (digit: number) => `Rack locked: the newest tile, ${digit}, slid off.`,
    },
    ko: {
      bust: (pot: number) => `실패: 판돈 ${pot}포인트와 건 포인트를 잃었습니다.`,
      bustEmpty: "실패: 건 포인트를 잃었습니다.",
      tsumo: (amount: number) => `쯔모: ${amount}포인트를 받았습니다.`,
      limit: (amount: number) => `판돈이 가득 찼습니다: ${amount}포인트를 받았습니다.`,
      locked: (digit: number) => `타일판 잠김: 가장 새 타일(${digit})이 버려졌습니다.`,
    },
  } as const;

  describe.each(["en", "ko"] as const)("in %s", (language) => {
    const copy = lines[language];
    const region = () => screen.getByRole("status");

    it("states the pot a bust lost, and an empty ride's lost stick", () => {
      const { unmount } = renderPanel({ ...incorrect, bust: { pot: getRiichiPot(3) } }, [], language);
      expect(within(region()).getByText(copy.bust(getRiichiPot(3)))).toBeInTheDocument();
      unmount();
      renderPanel({ ...incorrect, bust: { pot: 0 } }, [], language);
      expect(within(region()).getByText(copy.bustEmpty)).toBeInTheDocument();
    });

    it("states a Tsumo's bank with the stake returned", () => {
      renderPanel({ ...correct, banked: { pot: getRiichiPot(2), byLimit: false } }, [], language);
      expect(within(region()).getByText(copy.tsumo(getRiichiPot(2) + RIICHI_STAKE))).toBeInTheDocument();
    });

    it("states the limit's bank", () => {
      renderPanel({ ...correct, banked: { pot: limitPot, byLimit: true } }, [], language);
      expect(within(region()).getByText(copy.limit(limitPot + RIICHI_STAKE))).toBeInTheDocument();
    });

    it("says the rack is locked", () => {
      renderPanel({ ...correct, lockedDiscard: tile(7, "dropped") }, [], language);
      expect(within(region()).getByText(copy.locked(7))).toBeInTheDocument();
    });

    // Review focus 3: the fifth answer overflows, so the limit and the lock
    // arrive together.
    it("gives the limit line before the locked line when both arrive", () => {
      renderPanel(
        { ...correct, banked: { pot: limitPot, byLimit: true }, lockedDiscard: tile(7, "dropped") },
        [],
        language,
      );
      const text = region().textContent ?? "";
      expect(text).toContain(copy.limit(limitPot + RIICHI_STAKE));
      expect(text).toContain(copy.locked(7));
      expect(text.indexOf(copy.limit(limitPot + RIICHI_STAKE))).toBeLessThan(text.indexOf(copy.locked(7)));
    });
  });

  it("gives no Riichi line to a result that carries none", () => {
    renderPanel(correct);
    expect(screen.getByRole("status").textContent).not.toMatch(/Bust|Tsumo|pot is full|locked/);
  });

  // FeedbackPanel sits above the actions row, so a line added by the Tsumo press
  // would push Next Round and the rack down. While Tsumo is offered the line's
  // height is already reserved, and the line takes its place.
  describe("the Tsumo line's reserved height", () => {
    const placeholder = () => screen.getByRole("status").querySelector(`.${styles.line}[aria-hidden="true"]`);

    it("holds an empty aria-hidden line while Tsumo is offered", () => {
      renderPanel(correct, [], "en", true);
      expect(placeholder()).not.toBeNull();
      expect(placeholder()).toBeEmptyDOMElement();
    });

    it("holds none otherwise", () => {
      renderPanel(correct, [], "en", false);
      expect(placeholder()).toBeNull();
    });

    it("is replaced by the Tsumo line once banked: the live region gains only that line", () => {
      const { rerender } = renderPanel(correct, [], "en", true);
      const before = screen.getByRole("status").textContent ?? "";
      const banked = { ...correct, banked: { pot: getRiichiPot(2), byLimit: false } };
      rerender(
        <I18nProvider initialLanguage="en">
          <FeedbackPanel result={banked} rewardTiles={[]} tsumoOffered={false} />
        </I18nProvider>,
      );
      const line = `Tsumo: banked ${getRiichiPot(2) + RIICHI_STAKE}.`;
      expect(placeholder()).toBeNull();
      const after = screen.getByRole("status").textContent ?? "";
      expect(after).toContain(line);
      expect(after.replace(line, "")).toBe(before);
    });
  });
});
