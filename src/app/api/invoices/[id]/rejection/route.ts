import { rejectInvoice } from "@/contracts/invoice";
import { getInvoiceDetail } from "@/server/invoices";
import { reject } from "@/server/review";
import { route } from "@/server/route";

export const POST = route(rejectInvoice, async ({ workspace, params, input }) => {
  await reject(workspace, params.id, input);
  return getInvoiceDetail(workspace, params.id);
});
