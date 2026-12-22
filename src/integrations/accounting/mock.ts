import "server-only";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { AccountingMode } from "@/contracts/workspace";
import { normalizeInvoiceNumber } from "@/domain/duplicates";
import type { Entry } from "@/domain/types";
import { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/server/db";
import { AccountingError, type AccountingSystem, type PostedBill } from "./adapter";

/**
 * Stands in for a real accounting system. It has its own tables, its own log
 * of the requests it received, and the faults such systems have in practice.
 */
export class MockAccounting implements AccountingSystem {
  constructor(
    private readonly tables: Db,
    private readonly workspaceId: string,
    private readonly mode: AccountingMode,
  ) {}

  async postBill(entry: Entry, { idempotencyKey, signal }: { idempotencyKey: string; signal: AbortSignal }): Promise<PostedBill> {
    if (this.mode === "unavailable") throw new AccountingError({ kind: "unavailable" });
    await sleep(120);

    if (this.mode === "rate_limited" && (await this.requestsSoFar(idempotencyKey)) < 2) {
      await this.logRequest(idempotencyKey, "rate limited");
      throw new AccountingError({ kind: "rate_limited", retryAfterMs: 500 });
    }

    const posted = await this.save(entry, idempotencyKey);
    if (this.mode === "timeout_after_save" && !posted.alreadyRecorded) {
      // The worst case: the bill is saved, but the answer never arrives.
      await sleep(60_000, undefined, { signal }).catch(() => {});
      throw new AccountingError({ kind: "timeout" });
    }
    return posted;
  }

  private async save(entry: Entry, idempotencyKey: string): Promise<PostedBill> {
    const payloadHash = createHash("sha256").update(JSON.stringify(entry)).digest("hex");
    const id = `BILL-${createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 8).toUpperCase()}`;
    // The unique key decides, not a check beforehand, so two requests at once still create one bill.
    const { count } = await this.tables.accountingBill.createMany({
      data: [{ id, workspaceId: this.workspaceId, idempotencyKey, payloadHash, payload: entry as unknown as Prisma.InputJsonValue }],
      skipDuplicates: true,
    });
    if (count === 1) {
      await this.logRequest(idempotencyKey, `created ${id}`);
      return { externalId: id, alreadyRecorded: false };
    }
    const existing = await this.tables.accountingBill.findUniqueOrThrow({ where: { idempotencyKey } });
    if (existing.payloadHash !== payloadHash) {
      await this.logRequest(idempotencyKey, "refused: same key, different bill");
      const reason = `Key already used for a different bill (${normalizeInvoiceNumber(entry.invoiceNumber)})`;
      throw new AccountingError({ kind: "rejected", reason });
    }
    await this.logRequest(idempotencyKey, `returned existing ${existing.id}`);
    return { externalId: existing.id, alreadyRecorded: true };
  }

  private requestsSoFar(idempotencyKey: string): Promise<number> {
    return this.tables.accountingRequest.count({ where: { workspaceId: this.workspaceId, idempotencyKey } });
  }

  private async logRequest(idempotencyKey: string, result: string): Promise<void> {
    await this.tables.accountingRequest.create({ data: { workspaceId: this.workspaceId, idempotencyKey, result } });
  }
}
