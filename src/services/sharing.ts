import { isClassicWin } from "../game/selectors";
import type { GameState, Language } from "../game/types";
import { interpolate } from "../i18n/interpolate";
import { messages } from "../i18n/messages";

export type ShareStats = {
  score: number;
  totalRounds: number;
  longestStreak: number;
} & (
  | { mode: "endless"; won: false }
  /** `won`: a Classic run that reached the floor with tiles in hand. */
  | { mode: "classic"; won: boolean }
  | { mode: "riichi"; won: false; points: number; bestTsumo: number }
);

/** The statistics a finished run shows and shares. */
export function getShareStats(state: GameState): ShareStats {
  const figures = { score: state.score, totalRounds: state.totalRounds, longestStreak: state.longestStreak };
  switch (state.mode) {
    case "classic":
      return { mode: "classic", won: isClassicWin(state), ...figures };
    case "endless":
      return { mode: "endless", won: false, ...figures };
    case "riichi": {
      if (!state.riichi) throw new Error("A Riichi run has no Riichi state.");
      return { mode: "riichi", won: false, points: state.riichi.points, bestTsumo: state.riichi.bestTsumo, ...figures };
    }
    default: {
      const unhandled: never = state.mode;
      throw new Error(`Unhandled mode: ${String(unhandled)}`);
    }
  }
}

// §1.15: Classic names its mode and outcome ahead of the rounds; Endless's
// first line is unchanged. The words are the dictionary's, so the shared text
// and the screen cannot drift apart.
function shareHeading(stats: ShareStats, language: Language): string {
  const { mode, gameOver, share } = messages[language];
  switch (stats.mode) {
    case "endless":
      return "ozterisk";
    case "classic":
      return `ozterisk ${mode.classic} — ${stats.won ? gameOver.winTitle : gameOver.title}`;
    case "riichi":
      return interpolate(share.riichiHeading, { points: stats.points });
    default: {
      const unhandled: never = stats;
      throw new Error(`Unhandled mode: ${String(unhandled)}`);
    }
  }
}

// Riichi leads with points, so its first line is the whole heading and its
// body swaps Score and Longest streak for the best tsumo.
export function formatShareText(stats: ShareStats, language: Language, url: string): string {
  const heading = shareHeading(stats, language);
  const { gameOver } = messages[language];
  if (language === "ko") {
    if (stats.mode === "riichi") {
      return `${heading}\n라운드: ${stats.totalRounds}\n${gameOver.bestTsumo}: ${stats.bestTsumo}\n\n이 기록을 넘을 수 있나요?\n${url}`;
    }
    return `${heading} — 라운드: ${stats.totalRounds}\n점수: ${stats.score}\n최장 연속 정답: ${stats.longestStreak}\n\n이 기록을 넘을 수 있나요?\n${url}`;
  }
  if (stats.mode === "riichi") {
    return `${heading}\nRounds: ${stats.totalRounds}\n${gameOver.bestTsumo}: ${stats.bestTsumo}\n\nCan you beat it?\n${url}`;
  }
  return `${heading} — Rounds: ${stats.totalRounds}\nScore: ${stats.score}\nLongest streak: ${stats.longestStreak}\n\nCan you beat it?\n${url}`;
}

export interface ShareDependencies {
  nativeShare?: (data: ShareData) => Promise<void>;
  writeClipboard: (text: string) => Promise<void>;
}

export type ShareOutcome = "shared" | "copied" | "failed";

export async function shareResult(
  text: string,
  url: string,
  dependencies: ShareDependencies,
): Promise<ShareOutcome> {
  if (dependencies.nativeShare) {
    try {
      await dependencies.nativeShare({ text, url });
      return "shared";
    } catch {
      return "failed";
    }
  }
  return copyResult(text, dependencies);
}

export async function copyResult(
  text: string,
  dependencies: Pick<ShareDependencies, "writeClipboard">,
): Promise<ShareOutcome> {
  try {
    await dependencies.writeClipboard(text);
    return "copied";
  } catch {
    return "failed";
  }
}
