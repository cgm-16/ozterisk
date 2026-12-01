import { useState } from "react";
import { useI18n } from "../../i18n/I18nContext";
import styles from "./GameHud.module.css";

export interface GameHudProps {
  score: number;
  currentStreak: number;
  round: number;
  /** Classic's live capacity. Endless omits it: its CapacityMeter says it. */
  capacity?: number;
  /** Riichi's headline. When given, it replaces Score and takes Round's primary emphasis. */
  points?: number;
}

export function GameHud({ score, currentStreak, round, capacity, points }: GameHudProps) {
  const { t } = useI18n();

  // 10e needs a number that is no longer in state: the count that falls is the
  // streak being replaced, and the props carry only the streak that replaced
  // it. Adjusted during render rather than in an effect, so the fall and the
  // zero it uncovers are in the DOM in the same commit and neither flashes on
  // its own. A break is a streak that had something to lose reaching zero: a
  // rise is not this moment, and neither is the first render of a run.
  const [previousStreak, setPreviousStreak] = useState(currentStreak);
  const [brokenFrom, setBrokenFrom] = useState<number | null>(null);
  if (previousStreak !== currentStreak) {
    setPreviousStreak(currentStreak);
    setBrokenFrom(currentStreak === 0 && previousStreak > 0 ? previousStreak : null);
  }

  return (
    <dl className={styles.hud}>
      <div className={styles.entry}>
        <dt>{t("hud.round")}</dt>
        <dd className={points === undefined ? styles.primary : undefined}>{round}</dd>
      </div>
      <div className={styles.entry}>
        <dt>{t(points === undefined ? "hud.score" : "hud.points")}</dt>
        <dd className={points === undefined ? undefined : styles.primary}>{points ?? score}</dd>
      </div>
      <div className={styles.entry}>
        <dt>{t("hud.streak")}</dt>
        <dd
          className={
            currentStreak > 0 ? `${styles.streak} ${styles.streakActive}` : styles.streak
          }
        >
          {brokenFrom === null ? (
            currentStreak
          ) : (
            <>
              {/* The falling count and the zero it uncovers are siblings, never
                  nested: stacked opacities multiply, and the fall would be
                  invisible for exactly the half of the duration that should
                  read. The count is drawn by content: attr() rather than
                  written here, so it stays out of dd.textContent — App.test.tsx
                  reads the streak that way and a break must still read "0" —
                  and aria-hidden keeps it out of the accessible name, which
                  generated content does reach. */}
              <span className={styles.counterFall} data-fallen={brokenFrom} aria-hidden="true" />
              <span className={styles.counterZero}>{currentStreak}</span>
            </>
          )}
        </dd>
      </div>
      {capacity !== undefined && (
        <div className={styles.entry}>
          <dt>{t("hud.capacity")}</dt>
          <dd>{capacity}</dd>
        </div>
      )}
    </dl>
  );
}
