// Preview-only: the playtest log's in-memory store. T96 deletes it.
import { useCallback, useMemo, useRef } from "react";
import type { GameState } from "../game/types";
import { formatPlaytestLog, toPlaytestRecord, type PlaytestRecord } from "./playtestLog";

// Nothing is stored or sent: the records live in a ref until the page unloads,
// and a ref keeps recording from rendering.
export function usePlaytestLog() {
  const run = useRef(0);
  const records = useRef(new Map<string, PlaytestRecord>());

  const startRun = useCallback(() => {
    run.current += 1;
  }, []);

  // Keyed by run and round, so a repeat (StrictMode, a re-fired advance) overwrites.
  const record = useCallback((state: GameState) => {
    const next = toPlaytestRecord(state, run.current);
    records.current.set(`${next.run}:${next.round}`, next);
  }, []);

  const text = useCallback(
    () =>
      formatPlaytestLog(
        [...records.current.values()].sort((a, b) => a.run - b.run || a.round - b.round),
      ),
    [],
  );

  return useMemo(() => ({ startRun, record, text }), [startRun, record, text]);
}
