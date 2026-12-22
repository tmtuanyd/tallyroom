import { addDecimals, compareDecimals, minDecimal, multiplyToMinor, percentOf, subtractDecimals } from "./decimal";
import { PRICE_TOLERANCE } from "./policy";
import type { Bill, GoodsReceipt, InvoiceLine, LineComparison, LinePair, PurchaseOrder } from "./types";

/**
 * Three-way match. Which invoice line corresponds to which order line is a
 * judgement about wording and comes in as `pairs`; every number is computed here.
 */
export function compareLines(input: {
  lines: InvoiceLine[];
  pairs: LinePair[];
  order: PurchaseOrder;
  receipts: GoodsReceipt[];
  earlierBills: Bill[];
}): LineComparison[] {
  const { lines, pairs, order, receipts, earlierBills } = input;
  // Several invoice lines may draw on one order line, so use up what was received in turn.
  const available = new Map(
    order.lines.map(({ lineNo }) => {
      const received = sumFor(lineNo, receipts.flatMap((receipt) => receipt.lines));
      const billed = sumFor(lineNo, earlierBills.flatMap((bill) => bill.orderLines));
      return [lineNo, atLeastZero(subtractDecimals(received, billed))];
    }),
  );

  return lines.map((line, index) => {
    const position = index + 1;
    const orderLineNo = pairs.find((pair) => pair.invoiceLine === position)?.orderLine ?? null;
    const orderLine = order.lines.find(({ lineNo }) => lineNo === orderLineNo);
    const billed = {
      line: position,
      description: line.description,
      billedQuantity: line.quantity,
      billedPrice: line.unitPrice,
    };
    if (!orderLine) {
      return {
        ...billed,
        unit: null,
        orderLine: null,
        orderedQuantity: null,
        orderedPrice: null,
        receivedQuantity: null,
        overpricedMinor: 0,
        unreceivedMinor: 0,
      };
    }

    const received = available.get(orderLine.lineNo) ?? "0";
    const covered = minDecimal(line.quantity, received);
    available.set(orderLine.lineNo, subtractDecimals(received, covered));
    return {
      ...billed,
      unit: orderLine.unit,
      orderLine: orderLine.lineNo,
      orderedQuantity: orderLine.quantity,
      orderedPrice: orderLine.unitPrice,
      receivedQuantity: received,
      overpricedMinor: overpriced(line, orderLine.unitPrice),
      unreceivedMinor: multiplyToMinor(subtractDecimals(line.quantity, covered), line.unitPrice),
    };
  });
}

/** Zero when the price is at or below the order, or within tolerance. */
function overpriced(line: InvoiceLine, orderedPrice: string): number {
  if (compareDecimals(line.unitPrice, orderedPrice) <= 0) return 0;
  const atOrderPrice = multiplyToMinor(line.quantity, orderedPrice);
  const excess = multiplyToMinor(line.quantity, line.unitPrice) - atOrderPrice;
  const tolerated = Math.min(percentOf(atOrderPrice, PRICE_TOLERANCE.percent), PRICE_TOLERANCE.maxMinor);
  return excess > tolerated ? excess : 0;
}

function sumFor(lineNo: number, quantities: { lineNo: number; quantity: string }[]): string {
  return addDecimals("0", ...quantities.filter((entry) => entry.lineNo === lineNo).map((entry) => entry.quantity));
}

function atLeastZero(value: string): string {
  return compareDecimals(value, "0") < 0 ? "0" : value;
}
