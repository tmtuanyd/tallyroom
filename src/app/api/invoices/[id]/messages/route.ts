import { messageSupplier } from "@/contracts/invoice";
import { getInvoiceDetail } from "@/server/invoices";
import { message } from "@/server/review";
import { route } from "@/server/route";

export const POST = route(messageSupplier, async ({ workspace, params, input }) => {
  await message(workspace, params.id, input);
  return getInvoiceDetail(workspace, params.id);
});
