import type { Metadata } from "next";
import { accountingModeSchema } from "@/contracts/workspace";
import { Ledger } from "@/features/ledger/ledger";
import { accountingLog, listBills } from "@/server/ledger";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Ledger" };

export default async function LedgerPage() {
  const workspace = await requireWorkspace();
  const [bills, log] = await Promise.all([listBills(workspace), accountingLog(workspace)]);
  return <Ledger bills={bills} log={log} mode={accountingModeSchema.parse(workspace.accountingMode)} />;
}
