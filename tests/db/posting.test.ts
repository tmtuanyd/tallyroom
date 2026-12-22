import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { post } from "@/server/posting";
import { clear, correct } from "@/server/review";
import { newWorkspace } from "./support";

afterAll(() => db().$disconnect());

const accountingBills = (workspaceId: string) => db().accountingBill.count({ where: { workspaceId } });

describe("posting", () => {
  it("records one bill when the first answer is lost", async () => {
    const workspace = await newWorkspace("timeout_after_save");
    const { id, version } = await workspace.detail("clean-linen");
    await post(await workspace.as("tom"), id, version);

    const after = await workspace.detail("clean-linen");
    expect(after.status).toBe("POSTED");
    expect(after.posting?.attempts.map(({ outcome }) => outcome)).toEqual(["timeout", "already_recorded"]);
    expect(await accountingBills(workspace.id)).toBe(1);
  });

  it("waits when it is rate limited", async () => {
    const workspace = await newWorkspace("rate_limited");
    const { id, version } = await workspace.detail("clean-linen");
    await post(await workspace.as("tom"), id, version);
    const { posting } = await workspace.detail("clean-linen");
    expect(posting?.attempts.map(({ outcome }) => outcome)).toEqual(["rate_limited", "rate_limited", "recorded"]);
  });

  it("posts once when two people press the button together", async () => {
    const workspace = await newWorkspace();
    const { id, version } = await workspace.detail("clean-linen");
    const results = await Promise.allSettled([
      post(await workspace.as("tom"), id, version),
      post(await workspace.as("ines"), id, version),
    ]);
    expect(results.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
    expect(await accountingBills(workspace.id)).toBe(1);
  });

  it("freezes the entry while the outcome is unknown, then retries with the same key and content", async () => {
    const workspace = await newWorkspace("unavailable");
    const { id, version } = await workspace.detail("clean-linen");
    await post(await workspace.as("tom"), id, version);

    const failed = await workspace.detail("clean-linen");
    expect(failed.status).toBe("POST_FAILED");
    expect(failed.posting?.attempts).toHaveLength(4);
    const change = correct(await workspace.as("tom"), id, { version: failed.version, target: { header: "grossTotal" }, value: "1.00" });
    await expect(change).rejects.toMatchObject({ code: "conflict" });

    await db().workspace.update({ where: { id: workspace.id }, data: { accountingMode: "healthy" } });
    await post(await workspace.as("tom"), id, failed.version);
    const posted = await workspace.detail("clean-linen");
    expect(posted.status).toBe("POSTED");
    expect(posted.posting?.attempts.at(-1)?.number).toBe(5);
    expect(posted.posting?.idempotencyKey).toBe(failed.posting?.idempotencyKey);
  });

  it("sends the same bytes after a restart, so the accounting system recognises its own bill", async () => {
    const workspace = await newWorkspace("healthy");
    const { id, version } = await workspace.detail("clean-linen");
    await post(await workspace.as("tom"), id, version);
    // As if the process had died after accounting saved the bill but before we wrote that down.
    await db().bill.deleteMany({ where: { invoiceId: id } });
    await db().invoice.update({ where: { id }, data: { status: "POSTING", statusChangedAt: new Date(Date.now() - 120_000) } });

    await post(await workspace.as("tom"), id, version + 2);
    const { posting, status } = await workspace.detail("clean-linen");
    expect(status).toBe("POSTED");
    expect(posting?.attempts.map(({ outcome }) => outcome)).toEqual(["recorded", "already_recorded"]);
    expect(await accountingBills(workspace.id)).toBe(1);
  });

  it("enforces limits and open findings on the server", async () => {
    const workspace = await newWorkspace();
    const ovens = await workspace.detail("large-ovens");
    await expect(post(await workspace.as("tom"), ovens.id, ovens.version)).rejects.toMatchObject({ code: "forbidden" });
    const packaging = await workspace.detail("quantity-packaging");
    await expect(post(await workspace.as("ines"), packaging.id, packaging.version)).rejects.toMatchObject({ code: "forbidden" });
    expect(await accountingBills(workspace.id)).toBe(0);
  });

  it("needs two people for a changed bank account", async () => {
    const workspace = await newWorkspace();
    const before = await workspace.detail("bank-refrigeration");
    const [finding] = before.findings;
    if (!finding) throw new Error("Expected a finding");
    const confirmation = { version: before.version, findingKey: finding.key, fingerprint: finding.fingerprint, note: "Called the number on file" };
    await expect(clear(await workspace.as("maya"), before.id, confirmation)).rejects.toMatchObject({ code: "forbidden" });
    await clear(await workspace.as("tom"), before.id, confirmation);
    await expect(post(await workspace.as("tom"), before.id, before.version + 1)).rejects.toMatchObject({ code: "forbidden" });
    await post(await workspace.as("ines"), before.id, before.version + 1);
    expect((await workspace.detail("bank-refrigeration")).status).toBe("POSTED");
  });
});
