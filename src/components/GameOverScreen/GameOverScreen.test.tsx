import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n/I18nContext";
import type { ShareDependencies } from "../../services/sharing";
import { CLASSIC_FLOOR } from "../../game/balance";
import { makeEquation, makeTile } from "../../test/fixtures";
import { LanguageToggle } from "../LanguageToggle/LanguageToggle";
import { GameOverScreen, type GameOverScreenProps } from "./GameOverScreen";
import styles from "./GameOverScreen.module.css";

const STATS = { mode: "endless", won: false, score: 7, totalRounds: 9, longestStreak: 4 } as const;
const EQUATION = makeEquation(2, 3);
const URL = "https://example.test/";
const EN_TEXT =
  "ozterisk — Rounds: 9\nScore: 7\nLongest streak: 4\n\nCan you beat it?\nhttps://example.test/";
const KO_TEXT =
  "ozterisk — 라운드: 9\n점수: 7\n최장 연속 정답: 4\n\n이 기록을 넘을 수 있나요?\nhttps://example.test/";

function renderScreen(overrides: Partial<GameOverScreenProps> = {}) {
  const onPlayAgain = vi.fn();
  const dependencies: ShareDependencies = {
    writeClipboard: vi.fn().mockResolvedValue(undefined),
  };
  const { container } = render(
    <I18nProvider initialLanguage="en">
      <GameOverScreen
        equation={EQUATION}
        stats={STATS}
        hand={[]}
        url={URL}
        dependencies={dependencies}
        onPlayAgain={onPlayAgain}
        {...overrides}
      />
    </I18nProvider>,
  );
  return { onPlayAgain, dependencies, container };
}

describe("GameOverScreen", () => {
  // §1.10: a Classic win is complete, not stopped, so it names itself and
  // shows no equation — there is nothing left to explain.
  it("states Run Complete and its reason on a Classic win, with no equation", () => {
    renderScreen({ stats: { ...STATS, mode: "classic", won: true } });
    expect(screen.getByRole("heading", { name: "Run Complete" })).toBeInTheDocument();
    expect(screen.getByText("You reached the floor with tiles in hand.")).toBeInTheDocument();
    expect(screen.queryByText("Game Over")).not.toBeInTheDocument();
    expect(screen.queryByText("2 × 3 =", { exact: false })).not.toBeInTheDocument();
  });

  // §1.12: a win's verdict is gold, not the loss's vermilion, and the slot
  // the loss gives its terminal equation holds the floor's sockets with the
  // tiles still in them.
  it("sets a Classic win in gold and shows its final hand in the floor's sockets", () => {
    const hand = [makeTile(1, "a"), makeTile(4, "b"), makeTile(4, "c"), makeTile(9, "d")];
    renderScreen({ stats: { ...STATS, mode: "classic", won: true }, hand });

    const strip = screen.getByRole("img", {
      name: `Finished with 4 tiles in ${CLASSIC_FLOOR} sockets`,
    });
    expect(strip.children).toHaveLength(CLASSIC_FLOOR);
    expect(within(strip).getAllByText(/^\d$/)).toHaveLength(4);
    expect(screen.getByRole("heading", { name: "Run Complete" })).toHaveClass(styles.won);
  });

  it("keeps the loss's heading out of gold and shows no final hand", () => {
    renderScreen({ stats: { ...STATS, mode: "classic", won: false }, hand: [makeTile(3, "a")] });
    expect(screen.getByRole("heading", { name: "Game Over" })).not.toHaveClass(styles.won);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("renders a Classic loss like an Endless one", () => {
    renderScreen({ stats: { ...STATS, mode: "classic", won: false } });
    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(screen.getByText("Not enough tiles left to answer.")).toBeInTheDocument();
  });

  it("renders the terminal equation and its reason inside the main landmark", () => {
    renderScreen({ equation: makeEquation(7, 8) });

    const main = screen.getByRole("main");
    expect(within(main).getByText("7 × 8 =")).toBeInTheDocument();
    expect(within(main).getByText("Not enough tiles left to answer.")).toBeInTheDocument();
  });

  // §1.10: gameOver is the only phase that prints the product. During play
  // the answer slots complete the equation, and a run that ends on "not
  // enough tiles left to answer" never reaches feedback — so without this
  // the player is shown an equation whose answer they were never told.
  it("prints the product of the terminal equation", () => {
    renderScreen({ equation: makeEquation(7, 8) });

    const main = screen.getByRole("main");
    expect(within(main).getByText("56")).toBeInTheDocument();
    // The equation text keeps an element of its own: this suite and
    // App.test.tsx both pin it by exact text, and a product absorbed into
    // that element would match neither.
    expect(within(main).getByText("7 × 8 =")).toBeInTheDocument();
  });

  it("shows the run statistics", () => {
    renderScreen();
    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(screen.getByText("Score")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("Rounds played")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(screen.getByText("Longest streak")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("orders the statistics rounds, score, longest streak", () => {
    renderScreen();

    const rounds = screen.getByText("Rounds played");
    const score = screen.getByText("Score");
    const streak = screen.getByText("Longest streak");

    // DOCUMENT_POSITION_FOLLOWING (4) means the argument node comes after `this` node.
    expect(rounds.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(score.compareDocumentPosition(streak) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Spec §7: Riichi leads with Points and reports its best tsumo; it has no
  // Score, and its title and reason are Endless's, never Classic's win.
  it("lists a Riichi run's points, rounds, longest streak and best tsumo, with no score", () => {
    renderScreen({
      stats: { mode: "riichi", won: false, points: 14, bestTsumo: 7, score: 20, totalRounds: 9, longestStreak: 4 },
    });

    expect(screen.getByRole("heading", { name: "Game Over" })).toBeInTheDocument();
    expect(screen.getByText("Not enough tiles left to answer.")).toBeInTheDocument();
    expect(screen.queryByText("Score")).not.toBeInTheDocument();

    const labels = Array.from(document.querySelectorAll("dt"), (dt) => dt.textContent);
    expect(labels).toEqual(["Points", "Rounds played", "Longest streak", "Best tsumo"]);
    const values = Array.from(document.querySelectorAll("dd"), (dd) => dd.textContent);
    expect(values).toEqual(["14", "9", "4", "7"]);
    expect(screen.getByText("Points").nextElementSibling).toHaveClass(styles.primary!);
  });

  // Mirrors the HUD's emphasis guard in App.test.tsx: reading getComputedStyle
  // catches a `.primary` rule that loses the cascade, which a className
  // assertion would not.
  it("renders the rounds value at a larger computed font size than score", () => {
    renderScreen();

    const roundsValue = screen.getByText("Rounds played").nextElementSibling as HTMLElement;
    const scoreValue = screen.getByText("Score").nextElementSibling as HTMLElement;

    const roundsFontSize = parseFloat(getComputedStyle(roundsValue).fontSize);
    const scoreFontSize = parseFloat(getComputedStyle(scoreValue).fontSize);

    expect(roundsFontSize).toBeGreaterThan(scoreFontSize);
  });

  // The R shortcut has no other affordance in the product, so its hint has to
  // sit with the button it presses: after Play Again, before the alternatives.
  it("names the R shortcut between Play Again and the secondary actions, in either language", async () => {
    render(
      <I18nProvider initialLanguage="en">
        <LanguageToggle />
        <GameOverScreen
          equation={EQUATION}
          stats={STATS}
          hand={[]}
          url={URL}
          dependencies={{ writeClipboard: vi.fn().mockResolvedValue(undefined) }}
          onPlayAgain={vi.fn()}
        />
      </I18nProvider>,
    );

    const hint = screen.getByText("Press R to play again");
    const playAgain = screen.getByRole("button", { name: "Play Again" });
    const share = screen.getByRole("button", { name: "Share" });

    // DOCUMENT_POSITION_FOLLOWING (4) means the argument node comes after `this` node.
    expect(playAgain.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hint.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "한국어" }));

    expect(screen.getByText("R 키를 눌러 다시 하기")).toBeInTheDocument();
  });

  it("invokes the Play Again callback", async () => {
    const { onPlayAgain } = renderScreen();
    await userEvent.click(screen.getByRole("button", { name: "Play Again" }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
  });

  it("starts with an empty inline status", () => {
    renderScreen();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("shares natively and leaves the clipboard untouched when sharing succeeds", async () => {
    const nativeShare = vi.fn().mockResolvedValue(undefined);
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    renderScreen({ dependencies: { nativeShare, writeClipboard } });

    await userEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() => expect(nativeShare).toHaveBeenCalledTimes(1));
    expect(nativeShare).toHaveBeenCalledWith({ text: EN_TEXT, url: URL });
    expect(writeClipboard).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("falls back to copying and reports success when native sharing is unavailable", async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    renderScreen({ dependencies: { writeClipboard } });

    await userEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() => expect(writeClipboard).toHaveBeenCalledTimes(1));
    expect(writeClipboard).toHaveBeenCalledWith(EN_TEXT);
    expect(screen.getByRole("status")).toHaveTextContent("Result copied.");
  });

  it("shows an inline failure status when native sharing is rejected, without copying", async () => {
    const nativeShare = vi.fn().mockRejectedValue(new Error("cancelled"));
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    renderScreen({ dependencies: { nativeShare, writeClipboard } });

    await userEvent.click(screen.getByRole("button", { name: "Share" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not share or copy the result."),
    );
    expect(writeClipboard).not.toHaveBeenCalled();
  });

  it("always calls the clipboard writer for Copy Result and reports success", async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    renderScreen({ dependencies: { writeClipboard } });

    await userEvent.click(screen.getByRole("button", { name: "Copy Result" }));

    await waitFor(() => expect(writeClipboard).toHaveBeenCalledTimes(1));
    expect(writeClipboard).toHaveBeenCalledWith(EN_TEXT);
    expect(screen.getByRole("status")).toHaveTextContent("Result copied.");
  });

  // Queried by the CSS Modules key rather than by role: the chop is
  // aria-hidden, and a key that does not exist would render class="undefined"
  // with no error, so the selector is the guard.
  it("stamps the chop when a copy succeeds, with the status region still announcing", async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    const { container } = renderScreen({ dependencies: { writeClipboard } });

    expect(container.querySelector(`.${styles.chop}`)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Copy Result" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Result copied."));
    expect(container.querySelector(`.${styles.chop}`)).toBeInTheDocument();
  });

  it("renders no Copy playtest log button without playtestLog", () => {
    renderScreen();
    expect(screen.queryByRole("button", { name: "Copy playtest log" })).not.toBeInTheDocument();
  });

  it("renders Copy playtest log after Copy, and a click writes playtestLog's text and reports the copy", async () => {
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    const playtestLog = vi.fn().mockReturnValue("a log line");
    renderScreen({ dependencies: { writeClipboard }, playtestLog });

    const buttons = screen.getAllByRole("button").map((button) => button.textContent);
    expect(buttons.indexOf("Copy playtest log")).toBe(buttons.indexOf("Copy Result") + 1);
    expect(playtestLog).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Copy playtest log" }));

    await waitFor(() => expect(writeClipboard).toHaveBeenCalledTimes(1));
    expect(playtestLog).toHaveBeenCalledTimes(1);
    expect(writeClipboard).toHaveBeenCalledWith("a log line");
    expect(screen.getByRole("status")).toHaveTextContent("Result copied.");
  });

  it("shows an inline failure status when the clipboard write rejects", async () => {
    const writeClipboard = vi.fn().mockRejectedValue(new Error("denied"));
    renderScreen({ dependencies: { writeClipboard } });

    await userEvent.click(screen.getByRole("button", { name: "Copy Result" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not share or copy the result."),
    );
  });

  it("regenerates the share text in the current language at click time", async () => {
    const nativeShare = vi.fn().mockResolvedValue(undefined);
    const writeClipboard = vi.fn().mockResolvedValue(undefined);
    render(
      <I18nProvider initialLanguage="en">
        <LanguageToggle />
        <GameOverScreen
          equation={EQUATION}
          stats={STATS}
          hand={[]}
          url={URL}
          dependencies={{ nativeShare, writeClipboard }}
          onPlayAgain={vi.fn()}
        />
      </I18nProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(nativeShare).toHaveBeenCalledTimes(1));
    expect(nativeShare).toHaveBeenNthCalledWith(1, { text: EN_TEXT, url: URL });

    await userEvent.click(screen.getByRole("button", { name: "한국어" }));
    await userEvent.click(screen.getByRole("button", { name: "공유" }));

    await waitFor(() => expect(nativeShare).toHaveBeenCalledTimes(2));
    expect(nativeShare).toHaveBeenNthCalledWith(2, { text: KO_TEXT, url: URL });
  });

  // 11C. Cascade resolution, which jsdom does decide; that the stamp actually
  // plays, how long it holds and what it looks like are T56's to measure in a
  // browser. The animation names are longhands rather than the `animation`
  // shorthand precisely so this read is possible at all.
  it("stamps the chop only once a copy has succeeded", async () => {
    const { container } = renderScreen({
      dependencies: { writeClipboard: vi.fn().mockResolvedValue(undefined) },
    });

    expect(container.querySelector(`.${styles.chop}`)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Result copied."));

    const chop = container.querySelector(`.${styles.chop}`);
    expect(chop).not.toBeNull();
    expect(getComputedStyle(chop as Element).animationName).toBe("oz-chop");
    // The chop is reinforcement; the status region is the confirmation. A
    // screen reader must hear the copy from the region and never from here.
    expect(chop).toHaveAttribute("aria-hidden", "true");
  });

  it("leaves the chop unstamped when the share fails", async () => {
    const { container } = renderScreen({
      dependencies: {
        nativeShare: vi.fn().mockRejectedValue(new Error("cancelled")),
        writeClipboard: vi.fn().mockResolvedValue(undefined),
      },
    });

    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Could not share or copy the result."),
    );

    expect(container.querySelector(`.${styles.chop}`)).toBeNull();
  });
});
