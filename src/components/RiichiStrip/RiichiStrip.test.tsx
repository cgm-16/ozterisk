import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RIICHI_RIDE_LIMIT } from "../../game/balance";
import { getRiichiGain, getRiichiPot } from "../../game/selectors";
import type { Language, RiichiRide } from "../../game/types";
import { I18nProvider } from "../../i18n/I18nContext";
import { RiichiStrip } from "./RiichiStrip";
import styles from "./RiichiStrip.module.css";

function renderStrip(ride: RiichiRide | null, language: Language = "en") {
  return render(
    <I18nProvider initialLanguage={language}>
      <RiichiStrip ride={ride} />
    </I18nProvider>,
  );
}

const GAINS = Array.from({ length: RIICHI_RIDE_LIMIT }, (_, index) => `+${getRiichiGain(index + 1)}`);
const RIDE = { answers: 2, pot: getRiichiPot(2) };

describe("RiichiStrip", () => {
  it("lays the whole schedule out, unlit, before a declaration", () => {
    const { container } = renderStrip(null);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img")).toHaveAccessibleName("Riichi: not declared");
    const gains = [...container.querySelectorAll(`.${styles.gain}`)].map((gain) => gain.textContent);
    expect(gains).toEqual(GAINS);
    expect(container.querySelectorAll(`.${styles.lit}`)).toHaveLength(0);
    expect(container.querySelector(`.${styles.riding}`)).toBeNull();
  });

  it("states the pot, the next gain and the limit while riding", () => {
    const { container } = renderStrip(RIDE);
    expect(screen.getByRole("img")).toHaveAccessibleName(
      `Riichi: pot ${getRiichiPot(2)}, the next answer adds ${getRiichiGain(3)}, banks itself at ${getRiichiPot(RIICHI_RIDE_LIMIT)}`,
    );
    expect(screen.getByText(`pot ${getRiichiPot(2)} · next +${getRiichiGain(3)}`)).toBeInTheDocument();
    const gains = [...container.querySelectorAll(`.${styles.gain}`)];
    expect(gains.map((gain) => gain.classList.contains(styles.lit))).toEqual(
      GAINS.map((_, index) => index < RIDE.answers),
    );
    // The stick is placed at the head by the riding state, not mounted by it,
    // so its arrival is a transition rather than a pop.
    expect(container.querySelector(`.${styles.riding} .${styles.stick}`)).not.toBeNull();
  });

  it("names the ride in Korean", () => {
    renderStrip(RIDE, "ko");
    expect(screen.getByRole("img")).toHaveAccessibleName(
      `리치: 판돈 ${getRiichiPot(2)}, 다음 정답 +${getRiichiGain(3)}, ${getRiichiPot(RIICHI_RIDE_LIMIT)}에서 자동 정산`,
    );
  });

  // The accessibility suite takes the first live region on the screen as the
  // verdict, and the strip sits above the feedback panel's.
  it("is not a live region", () => {
    for (const ride of [null, RIDE]) {
      const { container, unmount } = renderStrip(ride);
      expect(container.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(0);
      unmount();
    }
  });
});
