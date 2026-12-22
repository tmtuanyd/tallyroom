import "server-only";
import { fromMinor } from "@/domain/decimal";
import { entrySchema, type Currency, type Entry } from "@/domain/types";
import { csvRow } from "@/integrations/csv";
import { db } from "./db";
import type { Workspace } from "./workspace";

export interface LedgerBill {
  id: string;
  invoiceId: string | null;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: Currency;
  grossMinor: number;
  externalId: string;
  postedAt: string;
  /** Null for the history that came with the sample data. */
  entry: Entry | null;
}

export async function listBills({ id: workspaceId }: Workspace): Promise<LedgerBill[]> {
  const rows = await db().bill.findMany({
    where: { workspaceId },
    include: { supplier: true, invoice: { include: { posting: true } } },
    orderBy: { postedAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    invoiceId: row.invoiceId,
    supplierName: row.supplier.name,
    invoiceNumber: row.invoiceNumber,
    invoiceDate: row.invoiceDate.toISOString().slice(0, 10),
    currency: row.currency as Currency,
    grossMinor: row.grossMinor,
    externalId: row.externalId,
    postedAt: row.postedAt.toISOString(),
    entry: row.invoice?.posting ? entrySchema.parse(row.invoice.posting.entry) : null,
  }));
}

/** What the mock accounting system saw, from its side. */
export async function accountingLog({ id: workspaceId }: Workspace) {
  const [requests, bills] = await Promise.all([
    db().accountingRequest.findMany({ where: { workspaceId }, orderBy: { id: "desc" }, take: 30 }),
    db().accountingBill.count({ where: { workspaceId } }),
  ]);
  return {
    bills,
    requests: requests.map(({ id, idempotencyKey, result, receivedAt }) => ({
      id: String(id),
      idempotencyKey,
      result,
      receivedAt: receivedAt.toISOString(),
    })),
  };
}

const COLUMNS = ["Accounting ID", "Supplier", "Invoice number", "Invoice date", "Due date", "Account", "Account name", "Debit GBP", "Credit GBP"];

/** Journal lines of everything posted from this workspace. */
export function journalCsv(bills: LedgerBill[]): string {
  const rows = bills.flatMap(({ entry, externalId, supplierName }) =>
    (entry?.lines ?? []).map((line) =>
      csvRow([
        { text: externalId },
        { text: supplierName },
        { text: entry?.invoiceNumber ?? "" },
        { text: entry?.invoiceDate ?? "" },
        { text: entry?.dueDate ?? "" },
        { text: line.accountCode },
        { text: line.accountName },
        { amount: fromMinor(line.debitMinor) },
        { amount: fromMinor(line.creditMinor) },
      ]),
    ),
  );
  return [COLUMNS.join(","), ...rows, ""].join("\r\n");
}
