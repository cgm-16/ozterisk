import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { RIICHI_STAKE } from "../../game/balance";
import { sortTiles } from "../../game/factories";
import type { GameAction, GameState } from "../../game/types";
import {
  canCallTsumo,
  canDeclareRiichi,
  getAnswerLength,
  getCapacity,
  getOverflowCount,
  isEndlessRules,
  isSubmissionReady,
} from "../../game/selectors";
import { useGameKeyboard } from "../../hooks/useGameKeyboard";
import { useI18n } from "../../i18n/I18nContext";
import { ActionButton } from "../ActionButton/ActionButton";
import { AnswerSlots } from "../AnswerSlots/AnswerSlots";
import { CapacityMeter } from "../CapacityMeter/CapacityMeter";
import { EquationBoard } from "../EquationBoard/EquationBoard";
import { FeedbackPanel } from "../FeedbackPanel/FeedbackPanel";
import { GameHud } from "../GameHud/GameHud";
import { OverflowControls } from "../OverflowControls/OverflowControls";
import { RiichiStrip } from "../RiichiStrip/RiichiStrip";
import { TileInventory } from "../TileInventory/TileInventory";
import styles from "./GameScreen.module.css";

// A Riichi call once made keeps its place, so nothing below or beside it moves
// before the next tap. Hidden, it leaves the accessibility tree and the tab
// order and keeps its box.
const SPENT_CALL: CSSProperties = { visibility: "hidden" };

export interface GameScreenProps {
  state: GameState;
  dispatch: React.Dispatch<GameAction>;
  onSubmit(): void;
  onNextRound(): void;
}

export function GameScreen({ state, dispatch, onSubmit, onNextRound }: GameScreenProps) {
  const { t } = useI18n();
  useGameKeyboard({ state, dispatch, onSubmit, onNextRound });

  // After a discard the round advances on its own (§1.7), once both halves of
  // the moment have played: the rack's exit and the verdict's celebration on
  // the answer slots. The celebration mounts with feedback, when the discard
  // completes, so a streak-8 burst (720ms) outlasts a 420ms exit, and
  // advancing on the exit alone unmounted it midway. Each half reports the
  // submission it settled, so a report from one round never counts for the
  // next.
  const [rackSettled, setRackSettled] = useState<number | null>(null);
  const [slotsSettled, setSlotsSettled] = useState<number | null>(null);
  const advancesAlone =
    state.phase === "feedback" && state.lastResult?.discarded === true;
  const readyToAdvance =
    advancesAlone && rackSettled === state.totalRounds && slotsSettled === state.totalRounds;
  const onNextRoundRef = useRef(onNextRound);
  useEffect(() => {
    onNextRoundRef.current = onNextRound;
  });
  useEffect(() => {
    if (readyToAdvance) onNextRoundRef.current();
  }, [readyToAdvance]);

  // Which call was just made, read off the state it left: a ride with no
  // answers yet was declared in this overflow or feedback (the feedback a
  // discard opens shows no controls), and a bank that is not the limit's was
  // Tsumo.
  const declared = state.riichi?.ride?.answers === 0;
  const tsumoCalled = state.lastResult?.banked?.byLimit === false;
  // A focused call that hides would leave focus on nothing the player can see;
  // it moves on, in the commit that hides the call. After a feedback call that
  // is Next Round. After the overflow's Riichi it is the rack, never a tile:
  // Enter or Space on a focused tile would mark it, and one mark completes the
  // discard unchosen. Neither move scrolls: the press is not to move the page.
  const screenRef = useRef<HTMLElement>(null);
  const rackRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const focused = document.activeElement;
    const screen = screenRef.current;
    if (!(focused instanceof HTMLElement) || !screen?.contains(focused)) return;
    if (getComputedStyle(focused).visibility !== "hidden") return;
    const next = state.phase === "overflow" ? rackRef.current : screen.querySelector<HTMLElement>(`.${styles.actions} button`);
    next?.focus({ preventScroll: true });
  }, [declared, tsumoCalled, state.phase]);

  // Reducer invariant (§2.5): equation === null only in `title`. GameScreen
  // never renders `title` (TitleScreen owns it), so this only guards the type.
  if (state.equation === null) return null;

  const { lastResult } = state;
  const rewardTiles =
    lastResult === null
      ? []
      : [
          ...state.inventory.filter((tile) => lastResult.rewardTileIds.includes(tile.id)),
          // The lock dropped it in the transition that gave it, so it is not in the hand.
          ...(lastResult.lockedDiscard ? [lastResult.lockedDiscard] : []),
        ];
  const declarable = canDeclareRiichi(state);
  const bankable = canCallTsumo(state);
  const riichiCall = (declarable || declared) && (
    <ActionButton
      variant="secondary"
      style={declarable ? undefined : SPENT_CALL}
      onClick={() => dispatch({ type: "DECLARE_RIICHI" })}
    >
      {t("action.riichi", { stake: RIICHI_STAKE })}
    </ActionButton>
  );

  return (
    <main ref={screenRef} className={styles.screen}>
      <GameHud
        score={state.score}
        currentStreak={state.currentStreak}
        round={state.round}
        // Classic states its live capacity as a number; its rack's plugs show
        // the descent, and twenty pips would be a second account of it (§1.10).
        capacity={state.mode === "classic" ? getCapacity(state.mode, state.totalRounds) : undefined}
        points={state.riichi?.points}
      />
      {/* Capacity is what you hold, and a tile in an answer slot is still
          yours — you can return it. Reading state.inventory alone would drop
          by one per selection and disagree with the rack beside it, which
          keeps a socket for every tile in the same union. */}
      {isEndlessRules(state.mode) && (
        <CapacityMeter held={state.inventory.length + state.selectedTiles.length} />
      )}
      {state.riichi && <RiichiStrip ride={state.riichi.ride} />}
      <EquationBoard equation={state.equation} />

      {state.phase === "answering" && (
        <AnswerSlots
          slotCount={getAnswerLength(state.equation)}
          selectedTiles={state.selectedTiles}
          onReturn={(tileId) => dispatch({ type: "RETURN_TILE", tileId })}
          disabled={false}
        />
      )}

      {/* Feedback keeps the slots mounted so the verdict lands on the tiles the
          player submitted. The reducer clears selectedTiles on submit and hands
          the same array to lastResult.submittedTiles, so that is where they are.
          No onReturn: read-only slots carry no button role, and the phase offers
          no control to take a tile back. */}
      {state.phase === "feedback" && lastResult !== null && (
        <AnswerSlots
          slotCount={getAnswerLength(state.equation)}
          selectedTiles={lastResult.submittedTiles}
          verdict={lastResult.kind}
          streak={state.currentStreak}
          disabled={false}
          onSettled={() => setSlotsSettled(state.totalRounds)}
        />
      )}

      <FeedbackPanel result={lastResult} rewardTiles={rewardTiles} tsumoOffered={bankable} />

      {state.phase === "answering" && (
        <div className={styles.actions}>
          <ActionButton onClick={onSubmit} disabled={!isSubmissionReady(state)}>
            {t("action.submit")}
          </ActionButton>

          <ActionButton
            variant="secondary"
            onClick={() => dispatch({ type: "CLEAR_SELECTION" })}
            disabled={state.selectedTiles.length === 0}
          >
            {t("action.clear")}
          </ActionButton>
        </div>
      )}

      {/* After a discard the round advances on its own once the rack has
          settled (§1.7), so there is nothing to press. Riichi's call sits
          beside Next Round in one row and keeps its slot once made, so Next
          Round neither remounts nor moves. */}
      {state.phase === "feedback" && !lastResult?.discarded && (
        state.riichi ? (
          <div className={styles.actions}>
            <ActionButton onClick={onNextRound}>{t("action.next")}</ActionButton>
            {riichiCall}
            {(bankable || tsumoCalled) && (
              <ActionButton
                variant="secondary"
                style={bankable ? undefined : SPENT_CALL}
                onClick={() => dispatch({ type: "CALL_TSUMO" })}
              >
                {t("action.tsumo", {
                  amount: (state.riichi.ride?.pot ?? lastResult?.banked?.pot ?? 0) + RIICHI_STAKE,
                })}
              </ActionButton>
            )}
          </div>
        ) : (
          <ActionButton onClick={onNextRound}>{t("action.next")}</ActionButton>
        )
      )}

      {state.phase === "overflow" && (
        <OverflowControls requiredCount={getOverflowCount(state)} />
      )}
      {state.phase === "overflow" && riichiCall}

      <TileInventory
        ref={state.riichi ? rackRef : undefined}
        // Only answering re-sorts, to keep lifted tiles in their sockets; every
        // other phase draws the reducer's order, which perches the newest
        // arrivals past capacity (§1.5 step 7).
        tiles={
          state.phase === "answering"
            ? sortTiles([...state.inventory, ...state.selectedTiles])
            : state.inventory
        }
        liftedIds={state.selectedTiles.map((tile) => tile.id)}
        capacity={getCapacity(state.mode, state.totalRounds)}
        // Classic's rack is drawn at the displayed round's capacity, which
        // moves only at the round change; the live capacity above says which
        // tiles are seated (§1.7a).
        stepped={state.mode === "classic"}
        drawnCapacity={getCapacity(state.mode, state.round - 1)}
        mode={state.phase === "answering" ? "select" : state.phase === "overflow" ? "discard" : "readOnly"}
        pendingDiscards={state.pendingDiscards}
        // A call is a reading of the rack, which sits mostly below the fold in
        // feedback on a phone; the controls above it come along.
        reveal={state.phase === "feedback" && (declarable || bankable)}
        lockedDrop={state.phase === "feedback" ? lastResult?.lockedDiscard : undefined}
        onSettled={() => {
          if (advancesAlone) setRackSettled(state.totalRounds);
        }}
        onTile={(tileId) => {
          if (state.phase === "answering") dispatch({ type: "SELECT_TILE", tileId });
          // The mark that reaches the required count completes the discard in the
          // reducer, so rendering an already-marked state still requires user action.
          if (state.phase === "overflow") dispatch({ type: "TOGGLE_DISCARD", tileId });
        }}
      />
    </main>
  );
}
