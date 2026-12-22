import { toMinor } from "@/domain/decimal";
import type { Bill, Extraction, HeaderField, InvoiceFacts, InvoiceHeader } from "@/domain/types";
import { HEADER_FIELDS } from "@/domain/types";
import { BILLS, ORDERS, RECEIPTS, SUPPLIERS } from "@/samples/records";
import { sampleInvoice, type SampleInvoice } from "@/samples/invoices";

/** A perfect reading of a sample, so rules can be tested without a model. */
export function perfectReading(sample: SampleInvoice): Extraction {
  const box = [100, 100, 200, 120];
  const header = Object.fromEntries(
    HEADER_FIELDS.map((field: HeaderField) => [field, { value: sample.header[field], box, confidence: "high" }]),
  ) as unknown as InvoiceHeader;
  return {
    header,
    lines: sample.lines.map((line) => ({ ...line, box, confidence: "high" })),
    embeddedInstructions: sample.embeddedInstruction ? [{ text: sample.embeddedInstruction, box }] : [],
  };
}

/** Facts for a sample with every line paired to the order line of the same price and quantity. */
export function factsFor(sampleId: string, change: Partial<InvoiceFacts> = {}): InvoiceFacts {
  const sample = sampleInvoice(sampleId);
  const order = ORDERS.find(({ number }) => number === sample.header.orderNumber) ?? null;
  return {
    invoiceId: "invoice-under-test",
    extraction: perfectReading(sample),
    supplier: SUPPLIERS.find(({ id }) => id === sample.supplierId) ?? null,
    order,
    receipts: RECEIPTS.filter(({ orderNumber }) => orderNumber === order?.number),
    pairs: sample.lines.map((line, index) => ({
      invoiceLine: index + 1,
      orderLine:
        order?.lines.find(({ unitPrice }) => toMinor(unitPrice) === toMinor(line.unitPrice))?.lineNo ??
        order?.lines[index]?.lineNo ??
        null,
    })),
    bills: BILLS.filter(({ supplierId }): boolean => supplierId === sample.supplierId) satisfies Bill[],
    ...change,
  };
}
