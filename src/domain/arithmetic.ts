import { compareDecimals, multiplyToMinor, percentOf, toMinor } from "./decimal";
import { FOREIGN_TAX_RATES, ROUNDING_TOLERANCE_MINOR, TAX_RATES } from "./policy";
import type { Extraction } from "./types";

export type ArithmeticProblem =
  | { kind: "line"; line: number; printedMinor: number; expectedMinor: number }
  | { kind: "net" | "tax" | "gross"; printedMinor: number; expectedMinor: number }
  | { kind: "rate"; line: number; rate: string };

/** Recomputes every sum on the invoice. A total that was not read is not a sum to check. */
export function checkArithmetic({ header, lines }: Extraction): ArithmeticProblem[] {
  const problems: ArithmeticProblem[] = [];
  lines.forEach((line, index) => {
    const printedMinor = toMinor(line.amount);
    const expectedMinor = multiplyToMinor(line.quantity, line.unitPrice);
    if (!closeEnough(printedMinor, expectedMinor)) {
      problems.push({ kind: "line", line: index + 1, printedMinor, expectedMinor });
    }
  });

  const net = header.netTotal.value === null ? null : toMinor(header.netTotal.value);
  const tax = header.taxTotal.value === null ? null : toMinor(header.taxTotal.value);
  const gross = header.grossTotal.value === null ? null : toMinor(header.grossTotal.value);

  const linesTotal = lines.reduce((total, line) => total + toMinor(line.amount), 0);
  if (net !== null && !closeEnough(net, linesTotal)) {
    problems.push({ kind: "net", printedMinor: net, expectedMinor: linesTotal });
  }

  const netByRate = groupNetByRate(lines);
  const expectedTax = netByRate.reduce((total, band) => total + percentOf(band.netMinor, band.rate), 0);
  // Each band is rounded separately, by us and by the supplier.
  if (tax !== null && Math.abs(tax - expectedTax) > ROUNDING_TOLERANCE_MINOR * netByRate.length) {
    problems.push({ kind: "tax", printedMinor: tax, expectedMinor: expectedTax });
  }
  if (net !== null && tax !== null && gross !== null && gross !== net + tax) {
    problems.push({ kind: "gross", printedMinor: gross, expectedMinor: net + tax });
  }
  return problems;
}

export function checkTaxRates(lines: Extraction["lines"], country: string): ArithmeticProblem[] {
  const allowed = TAX_RATES[country] ?? FOREIGN_TAX_RATES;
  return lines.flatMap((line, index) =>
    allowed.some((rate) => compareDecimals(rate, line.taxRate) === 0)
      ? []
      : [{ kind: "rate" as const, line: index + 1, rate: line.taxRate }],
  );
}

function groupNetByRate(lines: Extraction["lines"]): { rate: string; netMinor: number }[] {
  const bands: { rate: string; netMinor: number }[] = [];
  for (const line of lines) {
    const band = bands.find(({ rate }) => compareDecimals(rate, line.taxRate) === 0);
    if (band) band.netMinor += toMinor(line.amount);
    else bands.push({ rate: line.taxRate, netMinor: toMinor(line.amount) });
  }
  return bands;
}

function closeEnough(a: number, b: number): boolean {
  return Math.abs(a - b) <= ROUNDING_TOLERANCE_MINOR;
}
