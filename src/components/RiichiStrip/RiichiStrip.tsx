import { RIICHI_RIDE_LIMIT } from "../../game/balance";
import { getRiichiGain, getRiichiPot } from "../../game/selectors";
import type { RiichiRide } from "../../game/types";
import { useI18n } from "../../i18n/I18nContext";
import styles from "./RiichiStrip.module.css";

export interface RiichiStripProps {
  ride: RiichiRide | null;
}

const GAINS = Array.from({ length: RIICHI_RIDE_LIMIT }, (_, index) => getRiichiGain(index + 1));

/**
 * Riichi's bet on the table: the ride's whole schedule of gains, always drawn
 * and dim until a declaration places the stick at its head, and lit one gain
 * per answer while the ride lasts. Every element is in place riding or not, so
 * declaring changes classes, never the strip's height, and the rack below it
 * never moves. A picture, not a live region: the feedback panel announces.
 */
export function RiichiStrip({ ride }: RiichiStripProps) {
  const { t } = useI18n();
  const answers = ride?.answers ?? 0;
  const next = getRiichiGain(answers + 1);
  const label =
    ride === null
      ? t("riichi.idle")
      : t("riichi.strip", { pot: ride.pot, next, limit: getRiichiPot(RIICHI_RIDE_LIMIT) });

  return (
    <div className={ride === null ? styles.strip : `${styles.strip} ${styles.riding}`} role="img" aria-label={label}>
      <div className={styles.schedule}>
        <span className={styles.stick} />
        {GAINS.map((gain, index) => (
          <span key={gain} className={index < answers ? `${styles.gain} ${styles.lit}` : styles.gain}>
            +{gain}
          </span>
        ))}
      </div>
      <p className={styles.pot}>{ride !== null && t("riichi.pot", { pot: ride.pot, next })}</p>
    </div>
  );
}
