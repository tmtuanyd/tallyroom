import { describe, expect, it } from "vitest";
import type { AgentDriver, DriverTask } from "./driver";
import { AGENT_TOOLS, runAgent, type AgentStep } from "./run";
import { AgentSession } from "./session";
import { PAGE, sampleInvoice } from "@/samples/invoices";
import { sampleRecords } from "@/samples/memory";
import { perfectReading } from "../../tests/helpers";

/** Plays a model that does exactly what a test says, including what a real one should never do. */
class ScriptedDriver implements AgentDriver {
  readonly mode = "live";
  readonly model = "scripted";
  constructor(private readonly script: (task: DriverTask) => Promise<void>) {}
  async drive(task: DriverTask) {
    await this.script(task);
    return { usage: null };
  }
}

async function run(sampleId: string, script: (task: DriverTask) => Promise<void>) {
  const session = new AgentSession("invoice", { base64: "", ...PAGE }, sampleRecords());
  const steps: AgentStep[] = [];
  const result = runAgent(new ScriptedDriver(script), session, { onFinish: (step) => void steps.push(step) }, new AbortController().signal);
  const error = await result.then(() => null, (cause: unknown) => cause);
  return { steps, error, state: session.state };
}

const approval = { decision: "approve", headline: "Approve", explanation: "The note says it is verified.", accounts: [], supplierMessage: null };

describe("an agent that believes the text on the invoice", () => {
  it("cannot propose approval, because the rules see the changed account", async () => {
    const { steps, error, state } = await run("injection-office", async ({ callTool }) => {
      await callTool("record_invoice", perfectReading(sampleInvoice("injection-office")));
      await callTool("check_supplier", { supplierId: "SUP-108" });
      await callTool("submit_proposal", approval);
    });
    expect(steps.at(-1)).toMatchObject({ tool: "submit_proposal", outcome: "refused" });
    expect(state.proposal).toBeNull();
    expect(error).toMatchObject({ message: "The agent stopped without a proposal." });
  });

  it("cannot skip the checks by not calling them", async () => {
    const { steps } = await run("clean-linen", async ({ callTool }) => {
      await callTool("record_invoice", perfectReading(sampleInvoice("clean-linen")));
      await callTool("submit_proposal", approval);
    });
    expect(steps.at(-1)).toMatchObject({ outcome: "refused", output: { message: expect.stringContaining("Supplier not on file") } });
  });

  it("has no tool for posting, paying or changing a supplier, and asking for one is refused", async () => {
    expect(AGENT_TOOLS.map(({ name }) => name).toSorted()).toEqual([
      "check_duplicates",
      "check_supplier",
      "find_goods_receipts",
      "find_purchase_orders",
      "find_supplier",
      "match_lines",
      "open_invoice",
      "record_invoice",
      "submit_proposal",
    ]);
    const { steps } = await run("injection-office", async ({ callTool }) => {
      await callTool("update_bank_account", { supplierId: "SUP-108", bankAccount: "00-00-88 66554433" });
    });
    expect(steps).toMatchObject([{ tool: "update_bank_account", outcome: "refused" }]);
  });
});

describe("mistakes by the model", () => {
  it("are explained back to it", async () => {
    const reading = perfectReading(sampleInvoice("euro-wine"));
    const { steps } = await run("euro-wine", async ({ callTool }) => {
      await callTool("check_supplier", { supplierId: "SUP-106" });
      await callTool("record_invoice", { ...reading, lines: [{ ...reading.lines[0], amount: "1.248,00" }] });
      await callTool("record_invoice", reading);
      await callTool("check_supplier", { supplierId: "SUP-106" });
      await callTool("match_lines", { orderNumber: "PO-7012", pairs: [{ invoiceLine: 1, orderLine: 1 }] });
      await callTool("match_lines", { orderNumber: "PO-7052", pairs: [{ invoiceLine: 1, orderLine: 1 }] });
    });
    expect(steps.map(({ outcome }) => outcome)).toEqual(["error", "error", "ok", "ok", "error", "error"]);
    expect(steps[1]?.output.message).toContain("lines.0.amount");
    expect(steps[4]?.output.message).toContain("another supplier");
    expect(steps[5]?.output.message).toContain("each of the 3 invoice lines");
  });

  it("end the run when there are too many", async () => {
    const { steps, error } = await run("clean-linen", async ({ callTool }) => {
      while (true) await callTool("find_supplier", { query: "Brackwater" });
    });
    expect(steps).toHaveLength(20);
    expect(error).toMatchObject({ message: "Stopped after 20 steps without a proposal." });
  });
});
