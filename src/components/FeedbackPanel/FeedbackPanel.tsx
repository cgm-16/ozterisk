import { RIICHI_STAKE } from "../../game/balance";
import type { RoundResult, Tile as TileModel } from "../../game/types";
import { useI18n } from "../../i18n/I18nContext";
import { Tile } from "../Tile/Tile";
import { tileGlyph } from "../Tile/tileFace";
import styles from "./FeedbackPanel.module.css";

export interface FeedbackPanelProps {
  /** Null while answering: the live region renders empty, so the verdict
   * arrives in a region that already exists. Some screen readers do not
   * announce what a region holds when it is inserted (#31). */
  result: RoundResult | null;
  rewardTiles: readonly TileModel[];
  /** Riichi: Tsumo is offered, so the line its press adds is already holding
   * its height. The panel sits above the actions, and a line added by the
   * press would push them and the rack down. */
  tsumoOffered?: boolean;
}

/** Renders the announced outcome, submitted answer, and any earned tiles. */
export function FeedbackPanel({ result, rewardTiles, tsumoOffered = false }: FeedbackPanelProps) {
  const { t } = useI18n();
  if (result === null) return <div className={styles.idle} role="status" aria-live="polite" />;
  const isCorrect = result.kind === "correct";
  const { bust, banked, lockedDiscard } = result;

  return (
    <div
      className={`${styles.panel} ${isCorrect ? styles.correct : styles.incorrect}`}
      role="status"
      aria-live="polite"
    >
      <p className={styles.headline}>{isCorrect ? t("result.correct") : t("result.incorrect")}</p>
      {/* What the round did to the pot, in the order bust, tsumo, limit, locked. */}
      {bust && <p className={styles.line}>{bust.pot > 0 ? t("result.bust", { pot: bust.pot }) : t("result.bustEmpty")}</p>}
      {banked && !banked.byLimit && (
        <p className={styles.line}>{t("result.tsumo", { amount: banked.pot + RIICHI_STAKE })}</p>
      )}
      {tsumoOffered && !banked && <p className={styles.line} aria-hidden="true" />}
      {banked?.byLimit && <p className={styles.line}>{t("result.limit", { amount: banked.pot + RIICHI_STAKE })}</p>}
      {lockedDiscard && <p className={styles.line}>{t("result.locked", { digit: tileGlyph(lockedDiscard) })}</p>}
      {isCorrect ? (
        <>
          <p className={styles.submitted}>{t("result.submitted", { value: result.correctValue })}</p>
          {rewardTiles.length > 0 && (
            <p className={styles.rewardSummary}>
              {t("result.rewards", { count: rewardTiles.length })}
            </p>
          )}
          {/* The tiles stay on screen and leave the accessibility tree: the
              panel announces itself, and §1.14's result.rewards states the
              count once. A reward in the hand carries "New tile" in its own
              accessible name until NEXT_ROUND clears isNew, but the lock's
              dropped tile is aria-hidden on the rail, so result.locked names
              its digit. */}
          <ul className={styles.rewards} aria-hidden="true">
            {rewardTiles.map((tile) => (
              <li key={tile.id} className={styles.reward}>
                <Tile value={tile} size="sm" state="reward" />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className={styles.comparison}>
          {/* A missed face spells no number, so each slot prints as engraved and a
              middle dot keeps "0–4" and "3" from reading as "0–43" (§1.14). */}
          <p>
            {t("result.submitted", {
              value: result.submittedValue ?? result.submittedTiles.map(tileGlyph).join("·"),
            })}
          </p>
          <p>{t("result.answer", { value: result.correctValue })}</p>
        </div>
      )}
    </div>
  );
}
