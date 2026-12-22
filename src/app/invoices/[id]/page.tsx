import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { accountingModeSchema } from "@/contracts/workspace";
import { InvoiceReview } from "@/features/invoice/invoice-review";
import { AppError } from "@/server/errors";
import { findNeighbours, getInvoiceDetail } from "@/server/invoices";
import { isLiveAvailable } from "@/server/runs";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Review an invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const workspace = await requireWorkspace();
  const invoice = await getInvoiceDetail(workspace, id).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "not_found") notFound();
    throw error;
  });
  return (
    <InvoiceReview
      // A different invoice is a different page: nothing half-typed may move across.
      key={id}
      initial={invoice}
      neighbours={await findNeighbours(workspace, id)}
      accountingMode={accountingModeSchema.parse(workspace.accountingMode)}
      isLive={isLiveAvailable()}
    />
  );
}
