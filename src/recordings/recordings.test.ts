import { describe, expect, it } from "vitest";
import { ReplayDriver } from "@/agent/drivers/replay";
import { promptHash } from "@/agent/recording";
import { runAgent } from "@/agent/run";
import { AgentSession } from "@/agent/session";
import { PAGE, SAMPLE_INVOICES } from "@/samples/invoices";
import { sampleRecords } from "@/samples/memory";
import { recordingFor } from ".";

describe("recorded runs", () => {
  it.each(SAMPLE_INVOICES)("$id: replaying gives the same results as the original run", async ({ id, expected }) => {
    const recording = recordingFor(id);
    const session = new AgentSession(id, { base64: "", ...PAGE }, sampleRecords());
    const { steps, findings } = await runAgent(new ReplayDriver(recording, "instant"), session, {}, new AbortController().signal);

    expect(steps.map(({ tool, output, outcome }) => ({ tool, output, outcome }))).toEqual(
      recording.steps.map(({ tool, output, outcome }) => ({ tool, output, outcome })),
    );
    expect(findings.proposal?.decision).toBe(expected.decision);
  });

  it("were made with the current prompt and tools", () => {
    const stale = SAMPLE_INVOICES.filter(({ id }) => recordingFor(id).promptHash !== promptHash());
    expect(stale).toEqual([]);
  });
});
