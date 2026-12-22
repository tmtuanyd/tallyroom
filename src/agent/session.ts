import { assess, type Assessment } from "@/domain/assess";
import type { Extraction, InvoiceFacts, LinePair, Proposal } from "@/domain/types";
import type { ApRecords } from "./records";
import { ToolError } from "./tools/tool";

/** What the agent has established so far. This is all that a run leaves behind. */
export interface AgentFindings {
  extraction: Extraction | null;
  supplierId: string | null;
  orderNumber: string | null;
  pairs: LinePair[];
  proposal: Proposal | null;
}

export class AgentSession {
  readonly state: AgentFindings = { extraction: null, supplierId: null, orderNumber: null, pairs: [], proposal: null };

  constructor(
    readonly invoiceId: string,
    readonly page: { base64: string; width: number; height: number },
    readonly records: ApRecords,
  ) {}

  requireExtraction(): Extraction {
    if (!this.state.extraction) throw new ToolError("Read the invoice with open_invoice, then call record_invoice first.");
    return this.state.extraction;
  }

  async assess(): Promise<Assessment> {
    return assess(await gatherFacts(this.invoiceId, { ...this.state, extraction: this.requireExtraction() }, this.records));
  }
}

export async function gatherFacts(
  invoiceId: string,
  known: Pick<AgentFindings, "supplierId" | "orderNumber" | "pairs"> & { extraction: Extraction },
  records: ApRecords,
): Promise<InvoiceFacts> {
  const { extraction, supplierId, orderNumber, pairs } = known;
  // One after another: inside a transaction these share a single connection.
  const supplier = supplierId ? await records.supplier(supplierId) : null;
  const bills = supplierId ? await records.billsFrom(supplierId) : [];
  const order = orderNumber ? await records.order(orderNumber) : null;
  const receipts = orderNumber ? await records.receiptsFor(orderNumber) : [];
  return { invoiceId, extraction, supplier, bills, order, receipts, pairs };
}
