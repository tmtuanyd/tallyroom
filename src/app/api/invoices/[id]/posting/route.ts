import { postInvoice } from "@/contracts/invoice";
import { getInvoiceDetail } from "@/server/invoices";
import { post } from "@/server/posting";
import { route } from "@/server/route";

export const POST = route(postInvoice, async ({ workspace, params, input }) => {
  await post(workspace, params.id, input.version);
  return getInvoiceDetail(workspace, params.id);
});
