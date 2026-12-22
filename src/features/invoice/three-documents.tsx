import type { InvoiceDetail } from "@/contracts/invoice";
import type { Currency } from "@/domain/types";
import { formatDate } from "@/domain/format";
import { Section } from "./section";
import { LineTally } from "./tally";

/** The three-way match: which papers were found, and where their figures part. */
export function ThreeDocuments({ invoice, currency }: { invoice: InvoiceDetail; currency: Currency }) {
  const { order, receipts, comparisons, extraction } = invoice;
  const differing = comparisons.filter((line) => line.orderLine === null || line.overpricedMinor > 0 || line.unreceivedMinor > 0);
  const agreeing = comparisons.filter((line) => !differing.includes(line));
  return (
    <Section title="Order, delivery and invoice">
      <ul className="mt-3 grid grid-cols-3 gap-2">
        <Paper kind="order" name="Order" number={order?.number ?? null} detail={order && formatDate(order.orderedOn)} />
        <Paper
          kind="receipt"
          name={receipts.length > 1 ? "Deliveries" : "Delivery"}
          number={receipts.map(({ number }) => number).join(", ") || null}
          detail={receipts[0] ? formatDate(receipts[0].receivedOn) : null}
        />
        <Paper
          kind="invoice"
          name="Invoice"
          number={extraction?.header.invoiceNumber.value ?? null}
          detail={extraction?.header.invoiceDate.value ? formatDate(extraction.header.invoiceDate.value) : null}
        />
      </ul>
      {order && order.currency !== currency && (
        <p className="mt-3 text-soft">Prices are not compared, because the order is in {order.currency} and the invoice in {currency}.</p>
      )}
      {comparisons.length > 0 && (
        <div className="mt-2 divide-y divide-line">
          {[...differing, ...agreeing].map((line) => (
            <LineTally key={line.line} line={line} currency={currency} pricesComparable={order?.currency === currency} />
          ))}
        </div>
      )}
    </Section>
  );
}

const PAPERS = {
  order: "bg-order text-[#10171c] shadow-[inset_0_0_0_1px_var(--order-edge)]",
  receipt: "bg-receipt text-[#10171c] shadow-[inset_0_0_0_1px_var(--receipt-edge)]",
  invoice: "bg-invoice text-[#10171c] shadow-[inset_0_0_0_1px_var(--invoice-edge)]",
};

function Paper({ kind, name, number, detail }: { kind: keyof typeof PAPERS; name: string; number: string | null; detail: string | null }) {
  if (!number) {
    return (
      <li className="rounded-paper border border-dashed border-line-strong px-3 py-2 text-soft">
        <span className="block text-sm">{name}</span>
        <span className="block font-semibold">None found</span>
      </li>
    );
  }
  return (
    <li className={`min-w-0 rounded-paper px-3 py-2 ${PAPERS[kind]}`}>
      <span className="block text-sm">{name}</span>
      <span className="figures block font-semibold [overflow-wrap:anywhere]">{number}</span>
      <span className="figures block text-sm">{detail}</span>
    </li>
  );
}
