import { getInvoice } from "@/contracts/invoice";
import { getInvoiceDetail } from "@/server/invoices";
import { route } from "@/server/route";

export const GET = route(getInvoice, ({ workspace, params }) => getInvoiceDetail(workspace, params.id));
