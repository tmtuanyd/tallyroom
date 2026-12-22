import { randomBytes } from "node:crypto";
import type { PersonId } from "@/domain/people";
import type { AccountingMode } from "@/contracts/workspace";
import { db } from "@/server/db";
import { getInvoiceDetail } from "@/server/invoices";
import { findWorkspace, openWorkspace, type Workspace } from "@/server/workspace";

export async function newWorkspace(accountingMode: AccountingMode = "healthy") {
  const token = randomBytes(16).toString("hex");
  const { id } = await openWorkspace(token, token);
  await db().workspace.update({ where: { id }, data: { accountingMode } });
  const as = async (actorId: PersonId): Promise<Workspace> => {
    await db().workspace.update({ where: { id }, data: { actorId } });
    const workspace = await findWorkspace(token);
    if (!workspace) throw new Error("Workspace missing");
    return workspace;
  };
  const invoice = async (sampleId: string) => {
    const { id: invoiceId } = await db().invoice.findUniqueOrThrow({ where: { workspaceId_sampleId: { workspaceId: id, sampleId } } });
    return invoiceId;
  };
  const detail = async (sampleId: string) => getInvoiceDetail(await as("tom"), await invoice(sampleId));
  return { id, token, as, invoice, detail };
}
