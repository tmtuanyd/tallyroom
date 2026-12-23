import { describe, expect, it } from "vitest";
import type { Run, RunEvent } from "@/contracts/invoice";
import { recordingFor } from "@/recordings";
import { describeStep, extractionFrom } from "./describe-step";
import { IDLE, reduceRun, type LiveRun } from "./use-agent-run";
import { newest } from "./use-invoice";

const run: Run = {
  id: "run-1",
  mode: "recorded",
  model: "claude-opus-5-6",
  status: "running",
  startedAt: "2026-12-23T09:00:00.000Z",
  metrics: null,
  error: null,
  steps: [],
};
const step = (index: number): Run["steps"][number] => ({ index, tool: "find_supplier", input: {}, output: {}, outcome: "ok", durationMs: 1 });
const play = (events: RunEvent[]) => events.reduce<LiveRun>(reduceRun, IDLE);

describe("following a run", () => {
  it("shows the step in progress until it is finished", () => {
    const working = play([{ type: "started", run, notice: null }, { type: "step_started", index: 0, tool: "find_supplier" }]);
    expect(working.current?.tool).toBe("find_supplier");
    expect(reduceRun(working, { type: "step_finished", step: step(0) })).toMatchObject({ current: null, run: { steps: [{ index: 0 }] } });
  });

  it("keeps steps in order when parallel calls finish out of order", () => {
    const { run: shown } = play([
      { type: "started", run, notice: null },
      { type: "step_finished", step: step(1) },
      { type: "step_finished", step: step(0) },
    ]);
    expect(shown?.steps.map(({ index }) => index)).toEqual([0, 1]);
  });

  it("forgets the last run when a new one is requested", () => {
    const failed = play([{ type: "started", run, notice: null }, { type: "failed", message: "Busy" }]);
    expect(reduceRun(failed, { type: "requested" })).toEqual({ ...IDLE, phase: "starting" });
  });
});

describe("answers from the server", () => {
  it("ignores one that is older than what is shown", () => {
    const [older, newer] = [{ version: 3 }, { version: 4 }];
    expect(newest(newer, older)).toBe(newer);
    expect(newest(older, newer)).toBe(newer);
    expect(newest(undefined, older)).toBe(older);
  });
});

describe("explaining steps", () => {
  const steps = recordingFor("quantity-packaging").steps.map((recorded, index) => ({ ...step(index), ...recorded }));

  it("says what every tool found", () => {
    const match = steps.find(({ tool }) => tool === "match_lines")!;
    expect(describeStep(match)).toMatchObject({ title: "Matched 2 lines with PO-7041", isProblem: true });
    expect(steps.map(describeStep).every(({ result }) => result !== "")).toBe(true);
  });

  it("falls back to the raw data when a tool answered in an unknown shape", () => {
    expect(describeStep({ ...step(0), output: { unexpected: true } })).toMatchObject({ title: "Searching the supplier file", result: "" });
  });

  it("takes the reading from the steps so far", () => {
    expect(extractionFrom(steps.slice(0, 1))).toBeNull();
    expect(extractionFrom(steps.slice(0, 2))?.lines).toHaveLength(2);
  });
});
