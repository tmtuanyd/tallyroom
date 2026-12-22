import { Check } from "lucide-react";
import { formatMoney, formatPrice } from "@/domain/format";
import type { Currency, LineComparison } from "@/domain/types";

/**
 * The three-way match, drawn like a tally stick: order, receipt and invoice on
 * one scale, a notch per unit. What the invoice claims beyond the others hangs
 * over the edge in red.
 */
export function LineTally({ line, currency, pricesComparable }: { line: LineComparison; currency: Currency; pricesComparable: boolean }) {
  const { description, unit, orderedQuantity, orderedPrice, receivedQuantity, billedQuantity, billedPrice } = line;
  if (orderedQuantity === null || orderedPrice === null || receivedQuantity === null) {
    return (
      <div className="py-4">
        <h3 className="text-base">{description}</h3>
        <p className="mt-0.5 text-stop">Not on the order</p>
      </div>
    );
  }
  const per = unit === "each" || unit === null ? null : unit;
  const hasQuantityGap = line.unreceivedMinor > 0;
  const hasPriceGap = line.overpricedMinor > 0 && pricesComparable;

  if (!hasQuantityGap && !hasPriceGap) {
    return (
      <div className="flex items-baseline gap-3 py-3">
        <Check aria-hidden className="size-4 shrink-0 translate-y-0.5 text-good" strokeWidth={3} />
        <h3 className="min-w-0 flex-1 text-base font-medium">{description}</h3>
        <p className="figures shrink-0 text-right text-sm text-soft">
          {billedQuantity} {pricesComparable ? `at ${formatPrice(billedPrice, currency)}` : "received"}
        </p>
      </div>
    );
  }
  return (
    <div className="py-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="min-w-0 text-base">{description}</h3>
        <p className="figures shrink-0 font-semibold text-stop">
          {formatMoney(hasQuantityGap ? line.unreceivedMinor : line.overpricedMinor, currency)} {hasQuantityGap ? "not received" : "too much"}
        </p>
      </div>
      {hasQuantityGap && (
        <Bars
          caption={per ? `Quantity (${per})` : "Quantity"}
          notches
          limit={Number(receivedQuantity)}
          rows={[
            { source: "order", label: "Ordered", value: Number(orderedQuantity), text: orderedQuantity },
            { source: "receipt", label: "Received", value: Number(receivedQuantity), text: receivedQuantity },
            { source: "invoice", label: "Invoiced", value: Number(billedQuantity), text: billedQuantity },
          ]}
        />
      )}
      {hasPriceGap && (
        <Bars
          caption={per ? `Price per ${per}` : "Price each"}
          notches={false}
          limit={Number(orderedPrice)}
          rows={[
            { source: "order", label: "Ordered", value: Number(orderedPrice), text: formatPrice(orderedPrice, currency) },
            { source: "invoice", label: "Invoiced", value: Number(billedPrice), text: formatPrice(billedPrice, currency) },
          ]}
        />
      )}
    </div>
  );
}

const SOURCES = {
  order: "bg-order shadow-[inset_0_0_0_1px_var(--order-edge)]",
  receipt: "bg-receipt shadow-[inset_0_0_0_1px_var(--receipt-edge)]",
  invoice: "bg-invoice shadow-[inset_0_0_0_1px_var(--invoice-edge)]",
} as const;

interface BarRow {
  source: keyof typeof SOURCES;
  label: string;
  value: number;
  text: string;
}

/** More notches than this blur into grey, so each one stands for several units. */
const MAX_NOTCHES = 40;

function Bars({ caption, rows, limit, notches }: { caption: string; rows: BarRow[]; limit: number; notches: boolean }) {
  const longest = Math.max(...rows.map(({ value }) => value));
  const perNotch = [1, 2, 5, 10, 20, 50, 100, 500].find((size) => longest / size <= MAX_NOTCHES) ?? 1000;
  const percent = (value: number) => `${(value / longest) * 100}%`;
  return (
    <table className="mt-3 w-full border-separate border-spacing-y-1">
      <caption className="mb-1 text-left text-sm text-faint">{caption}</caption>
      <tbody>
        {rows.map(({ source, label, value, text }) => {
          const within = Math.min(value, limit);
          const isOver = source === "invoice" && value > limit;
          return (
            <tr key={source}>
              <th scope="row" className="w-20 pr-3 text-left text-sm font-medium text-soft">
                {label}
              </th>
              <td className="p-0">
                <span aria-hidden className="relative flex h-6">
                  <span className={`h-full rounded-l-[3px] ${isOver ? "" : "rounded-r-[3px]"} ${SOURCES[source]}`} style={{ width: percent(isOver ? within : value) }} />
                  {isOver && (
                    <span
                      className="h-full rounded-r-[3px] shadow-[inset_0_0_0_1.5px_var(--stop)] [background:repeating-linear-gradient(135deg,var(--stop)_0_1.5px,var(--stop-wash)_1.5px_6px)]"
                      style={{ width: percent(value - limit) }}
                    />
                  )}
                  {notches && (
                    <span
                      className="absolute inset-y-0 left-0 opacity-25 [background-image:linear-gradient(to_right,transparent_calc(100%-1px),#10171c_0)]"
                      style={{ width: percent(value), backgroundSize: `${(perNotch / value) * 100}% 100%` }}
                    />
                  )}
                </span>
              </td>
              <td className={`figures w-18 pl-3 text-right font-semibold ${isOver ? "text-stop" : ""}`}>{text}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
