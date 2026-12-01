import { useState } from "react";
import { CLASSIC_FLOOR } from "../../game/balance";
import type { Equation, Tile as GameTile } from "../../game/types";
import { useI18n } from "../../i18n/I18nContext";
import {
  copyResult,
  formatShareText,
  shareResult,
  type ShareDependencies,
  type ShareOutcome,
  type ShareStats,
} from "../../services/sharing";
import { ActionButton } from "../ActionButton/ActionButton";
import { EquationBoard } from "../EquationBoard/EquationBoard";
import { Tile } from "../Tile/Tile";
import styles from "./GameOverScreen.module.css";

export interface GameOverScreenProps {
  equation: Equation;
  stats: ShareStats;
  /** The tiles still held. Only a Classic win shows them. */
  hand: readonly GameTile[];
  url: string;
  dependencies: ShareDependencies;
  onPlayAgain(): void;
  /** Preview only: returns the playtest log of every Riichi run since the page
   * loaded. Renders Copy playtest log, which calls it on click. */
  playtestLog?: () => string;
}

export function GameOverScreen({
  equation,
  stats,
  hand,
  url,
  dependencies,
  onPlayAgain,
  playtestLog,
}: GameOverScreenProps) {
  const { t, language } = useI18n();
  // "shared" renders no inline message: a successful native share hands off
  // to the OS share sheet, so there is nothing further to confirm here.
  const [status, setStatus] = useState<ShareOutcome | null>(null);

  const handleShare = async () => {
    const text = formatShareText(stats, language, url);
    const outcome = await shareResult(text, url, dependencies);
    setStatus(outcome);
  };

  const handleCopy = async () => {
    const text = formatShareText(stats, language, url);
    const outcome = await copyResult(text, dependencies);
    setStatus(outcome);
  };

  const handleCopyLog = async () => {
    if (!playtestLog) return;
    setStatus(await copyResult(playtestLog(), dependencies));
  };

  return (
    <main className={styles.screen}>
      <div className={styles.terminal}>
        {/* A Classic win shows no equation: the run is complete, and there is
            nothing left to explain. Its evidence takes the equation's slot
            instead: the floor's sockets and the tiles still in them. */}
        {stats.won ? (
          <div
            className={styles.finalHand}
            role="img"
            aria-label={t("gameOver.finalHand", { held: hand.length, floor: CLASSIC_FLOOR })}
          >
            {Array.from({ length: Math.max(CLASSIC_FLOOR, hand.length) }, (_, index) => {
              const tile = hand[index];
              return tile ? (
                <Tile key={tile.id} value={tile} size="sm" />
              ) : (
                <span key={`socket-${index}`} className={styles.socket} />
              );
            })}
          </div>
        ) : (
          <EquationBoard equation={equation} showProduct />
        )}
        {/* §1.8 keeps the terminal equation on screen to explain the loss, but
            the equation alone reads as a live prompt. The reason sits with the
            equation rather than inside the results block, so it defuses the
            thing it explains. */}
        <p className={styles.reason}>{t(stats.won ? "gameOver.winReason" : "gameOver.reason")}</p>
      </div>
      <h1 className={`${styles.title} ${stats.won ? styles.won : ""}`}>
        {t(stats.won ? "gameOver.winTitle" : "gameOver.title")}
      </h1>
      <dl className={styles.stats}>
        {stats.mode === "riichi" ? (
          <>
            <div className={styles.entry}>
              <dt>{t("hud.points")}</dt>
              <dd className={styles.primary}>{stats.points}</dd>
            </div>
            <div className={styles.entry}>
              <dt>{t("gameOver.rounds")}</dt>
              <dd>{stats.totalRounds}</dd>
            </div>
            <div className={styles.entry}>
              <dt>{t("gameOver.longestStreak")}</dt>
              <dd>{stats.longestStreak}</dd>
            </div>
            <div className={styles.entry}>
              <dt>{t("gameOver.bestTsumo")}</dt>
              <dd>{stats.bestTsumo}</dd>
            </div>
          </>
        ) : (
          <>
            <div className={styles.entry}>
              <dt>{t("gameOver.rounds")}</dt>
              <dd className={styles.primary}>{stats.totalRounds}</dd>
            </div>
            <div className={styles.entry}>
              <dt>{t("hud.score")}</dt>
              <dd>{stats.score}</dd>
            </div>
            <div className={styles.entry}>
              <dt>{t("gameOver.longestStreak")}</dt>
              <dd>{stats.longestStreak}</dd>
            </div>
          </>
        )}
      </dl>
      <div className={styles.actions}>
        <ActionButton onClick={onPlayAgain}>{t("action.playAgain")}</ActionButton>
        {/* `gameOver.restartHint` belongs here, between the primary action and
            the row of alternatives: it names the key that presses the button
            directly above it, and as meta text under a button it explains, it
            adds no focal point of its own. */}
        <p className={styles.restartHint}>{t("gameOver.restartHint")}</p>
        <div className={styles.secondaryActions}>
          <ActionButton variant="secondary" onClick={handleShare}>
            {t("action.share")}
          </ActionButton>
          <ActionButton variant="ghost" onClick={handleCopy}>
            {t("action.copy")}
          </ActionButton>
          {playtestLog && (
            <ActionButton variant="ghost" onClick={handleCopyLog}>
              {t("playtest.copyLog")}
            </ActionButton>
          )}
        </div>
      </div>
      {/* The chop is reinforcement, never the confirmation itself: §1.12 asks
          for colour plus shape or text, and a mark carries no announcement.
          The status region beside it stays the accessible confirmation, so the
          chop is hidden from it. */}
      <div className={styles.confirmation}>
        {status === "copied" ? (
          <span className={styles.chop} aria-hidden="true">
            ✳
          </span>
        ) : null}
        <p className={styles.status} role="status" aria-live="polite">
          {status === "copied" ? t("share.copied") : status === "failed" ? t("share.failed") : ""}
        </p>
      </div>
    </main>
  );
}
