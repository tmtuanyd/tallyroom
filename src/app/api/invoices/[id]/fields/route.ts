import { correctField } from "@/contracts/invoice";
import { getInvoiceDetail } from "@/server/invoices";
import { correct } from "@/server/review";
import { route } from "@/server/route";

export const PATCH = route(correctField, async ({ workspace, params, input }) => {
  await correct(workspace, params.id, input);
  return getInvoiceDetail(workspace, params.id);
});
