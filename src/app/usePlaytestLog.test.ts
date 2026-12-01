// Preview-only: tests the playtest log's store. T96 deletes this file with the log.
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeEquation, makeFeedbackState, makeRiichiState } from "../test/fixtures";
import { usePlaytestLog } from "./usePlaytestLog";

const feedbackAt = (round: number) =>
  makeRiichiState(makeFeedbackState(makeEquation(2, 3), { round, totalRounds: round }));
const lines = (text: string) => (text === "" ? [] : text.split("\n"));

describe("usePlaytestLog", () => {
  it("keeps one record for a run and round recorded twice, and adds one for a later round", () => {
    const { result } = renderHook(() => usePlaytestLog());
    result.current.startRun();
    result.current.record(feedbackAt(1));
    result.current.record(feedbackAt(1));
    expect(lines(result.current.text())).toHaveLength(1);

    result.current.record(feedbackAt(2));
    expect(lines(result.current.text()).map((line) => JSON.parse(line).round)).toEqual([1, 2]);
  });

  it("numbers runs from 1 and lists them in run and round order", () => {
    const { result } = renderHook(() => usePlaytestLog());
    result.current.startRun();
    result.current.record(feedbackAt(2));
    result.current.record(feedbackAt(1));
    result.current.startRun();
    result.current.record(feedbackAt(1));
    expect(lines(result.current.text()).map((line) => [JSON.parse(line).run, JSON.parse(line).round])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
    ]);
  });
});
