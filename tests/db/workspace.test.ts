import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import type { RunEvent } from "@/contracts/invoice";
import { SAMPLE_INVOICES } from "@/samples/invoices";
import { listAuditEvents } from "@/server/audit";
import { db } from "@/server/db";
import { getInvoiceDetail, listInbox } from "@/server/invoices";
import { takeAllowance, WINDOW } from "@/server/limits";
import { log } from "@/server/log";
import { WorkspaceRecords } from "@/server/records";
import { clear, correct, message, reject } from "@/server/review";
import { startAgentRun } from "@/server/runs";
import { findWorkspace, findWorkspaceForMcp, mcpTokenFor, openWorkspace } from "@/server/workspace";
import { sampleRecords } from "@/samples/memory";
import { newWorkspace } from "./support";

afterAll(() => db().$disconnect());

describe("a visitor's workspace", () => {
  it("starts with every sample, three of them unread", async () => {
    const workspace = await newWorkspace();
    const inbox = await listInbox(await workspace.as("tom"));
    expect(inbox).toHaveLength(SAMPLE_INVOICES.length);
    expect(inbox.filter(({ status }) => status === "NEW")).toHaveLength(3);
  });

  it("is created once when the first requests arrive together", async () => {
    const token = randomBytes(16).toString("hex");
    const opened = await Promise.all([1, 2, 3].map(() => openWorkspace(token, token)));
    expect(new Set(opened.map(({ id }) => id)).size).toBe(1);
  });

  it("cannot see another visitor's invoice", async () => {
    const [mine, theirs] = [await newWorkspace(), await newWorkspace()];
    const invoiceId = await theirs.invoice("clean-linen");
    await expect(getInvoiceDetail(await mine.as("ines"), invoiceId)).rejects.toMatchObject({ code: "not_found" });
    await expect(reject(await mine.as("ines"), invoiceId, { version: 1, reason: "Not mine" })).rejects.toMatchObject({ code: "not_found" });
  });

  it("ends when it expires, and is removed when the next one is created", async () => {
    const workspace = await newWorkspace();
    await db().workspace.update({ where: { id: workspace.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await findWorkspace(workspace.token)).toBeNull();
    expect(await findWorkspaceForMcp(mcpTokenFor(workspace.token))).toBeNull();
    await newWorkspace();
    expect(await db().workspace.findUnique({ where: { id: workspace.id } })).toBeNull();
    expect(await db().auditEvent.count({ where: { workspaceId: workspace.id } })).toBe(0);
  });

  it("reads the same records from the database as from memory", async () => {
    const workspace = await newWorkspace();
    const stored = new WorkspaceRecords(db(), workspace.id);
    const memory = sampleRecords();
    expect(await stored.order("PO-7090")).toEqual(await memory.order("PO-7090"));
    expect(await stored.receiptsFor("PO-7090")).toEqual(await memory.receiptsFor("PO-7090"));
    expect(await stored.searchSuppliers("Tolley & Marsh Produce Ltd")).toEqual(await memory.searchSuppliers("Tolley & Marsh Produce Ltd"));
  });
});

describe("allowances", () => {
  it("never hands out more than the limit, however many ask at once", async () => {
    const key = randomBytes(8).toString("hex");
    const taken = await Promise.all(Array.from({ length: 12 }, () => takeAllowance(key, 5, WINDOW.day)));
    expect(taken.filter(Boolean)).toHaveLength(5);
  });
});

describe("review", () => {
  it("runs the checks again after a correction and reopens what was accepted", async () => {
    const workspace = await newWorkspace();
    const before = await workspace.detail("quantity-packaging");
    const [finding] = before.findings;
    if (!finding) throw new Error("Expected a finding");
    await clear(await workspace.as("ines"), before.id, {
      version: before.version,
      findingKey: finding.key,
      fingerprint: finding.fingerprint,
      note: "The rest arrives tomorrow",
    });
    const accepted = await workspace.detail("quantity-packaging");
    expect(accepted.findings[0]?.clearance?.actorName).toBe("Ines Okafor");

    await correct(await workspace.as("ines"), before.id, { version: accepted.version, target: { line: 1, figure: "quantity" }, value: "23" });
    const corrected = await workspace.detail("quantity-packaging");
    expect(corrected.findings.find(({ code }) => code === "QUANTITY_ABOVE_RECEIVED")?.clearance).toBeNull();
    expect(corrected.findings.map(({ code }) => code)).toContain("LINE_ARITHMETIC");
    expect(corrected.corrections).toMatchObject([{ field: "line-1.quantity", from: "24", to: "23", actorId: "ines" }]);
  });

  it("refuses a change based on an old version", async () => {
    const workspace = await newWorkspace();
    const { id, version } = await workspace.detail("arithmetic-cleaning");
    const actor = await workspace.as("tom");
    const results = await Promise.allSettled([
      correct(actor, id, { version, target: { header: "grossTotal" }, value: "1432.80" }),
      reject(actor, id, { version, reason: "Wrong total" }),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
  });

  it("writes only to the address on file", async () => {
    const workspace = await newWorkspace();
    const { id, version } = await workspace.detail("bank-refrigeration");
    await message(await workspace.as("maya"), id, { version, subject: "Question", body: "Please call us." });
    const { messages, status } = await workspace.detail("bank-refrigeration");
    expect(status).toBe("AWAITING_SUPPLIER");
    expect(messages[0]?.recipient).toBe("accounts@dunmore-cold.example");
  });
});

describe("agent runs", () => {
  it("stores each step and leaves the invoice in review", async () => {
    const workspace = await newWorkspace();
    const invoiceId = await workspace.invoice("price-coffee");
    const events: RunEvent[] = [];
    const actor = await workspace.as("tom");
    const { finished } = await startAgentRun(actor, invoiceId, (event) => events.push(event), log);
    await expect(startAgentRun(actor, invoiceId, () => {}, log)).rejects.toMatchObject({ code: "conflict" });
    await finished;

    expect(events[0]).toMatchObject({ type: "started", run: { mode: "recorded" } });
    expect(events.at(-1)).toEqual({ type: "finished" });
    const detail = await workspace.detail("price-coffee");
    expect(detail.status).toBe("IN_REVIEW");
    expect(detail.run?.steps).toHaveLength(events.filter(({ type }) => type === "step_finished").length);
    expect(detail.findings.map(({ code }) => code)).toEqual(["PRICE_ABOVE_ORDER"]);
  });
});

describe("the audit log", () => {
  it("cannot be changed, even with direct access to the table", async () => {
    const workspace = await newWorkspace();
    const update = db().auditEvent.updateMany({ where: { workspaceId: workspace.id }, data: { summary: "Nothing happened" } });
    await expect(update).rejects.toThrow("Audit events cannot be changed");
  });

  it("pages without repeating or losing an event", async () => {
    const { id: workspaceId } = await newWorkspace();
    await db().auditEvent.createMany({
      data: Array.from({ length: 90 }, (_, index) => ({ workspaceId, actorKind: "system", actorId: "system", action: "test", summary: String(index), data: {} })),
    });
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await listAuditEvents(db(), workspaceId, cursor);
      seen.push(...page.events.map(({ id }) => id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(101);
    expect(new Set(seen).size).toBe(101);
  });
});
