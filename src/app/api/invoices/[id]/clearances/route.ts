import { clearFinding } from "@/contracts/invoice";
import { getInvoiceDetail } from "@/server/invoices";
import { clear } from "@/server/review";
import { route } from "@/server/route";

export const POST = route(clearFinding, async ({ workspace, params, input }) => {
  await clear(workspace, params.id, input);
  return getInvoiceDetail(workspace, params.id);
});
