/**
 * Exact decimal arithmetic. Amounts are integers in minor units (pence, cents);
 * quantities and unit prices stay decimal strings until they are multiplied.
 */

const DECIMAL = /^-?\d{1,9}(\.\d{1,4})?$/;
const SCALE = 4;

export function isDecimal(text: string): boolean {
  return DECIMAL.test(text);
}

/** "14.2" -> 142000n, four implied decimal places. */
function toScaled(text: string): bigint {
  if (!isDecimal(text)) throw new RangeError(`Not a decimal: ${text}`);
  const [whole = "0", fraction = ""] = text.replace("-", "").split(".");
  const value = BigInt(whole + fraction.padEnd(SCALE, "0"));
  return text.startsWith("-") ? -value : value;
}

/** Divides and rounds half away from zero, the usual rule on invoices. */
function divideRounded(value: bigint, divisor: bigint): number {
  const half = divisor / 2n;
  return Number((value < 0n ? value - half : value + half) / divisor);
}

/** "1130.00" -> 113000 */
export function toMinor(text: string): number {
  return divideRounded(toScaled(text), 100n);
}

export function fromMinor(minor: number): string {
  const digits = String(Math.abs(minor)).padStart(3, "0");
  return `${minor < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function multiplyToMinor(quantity: string, unitPrice: string): number {
  return divideRounded(toScaled(quantity) * toScaled(unitPrice), 1_000_000n);
}

/** `percent` of an amount in minor units, for example 20 or 7.5 per cent. */
export function percentOf(minor: number, percent: string): number {
  return divideRounded(BigInt(minor) * toScaled(percent), 1_000_000n);
}

/** Converts minor units with a rate such as "0.8462". */
export function convertMinor(minor: number, rate: string): number {
  return divideRounded(BigInt(minor) * toScaled(rate), 10_000n);
}

export function compareDecimals(a: string, b: string): number {
  const difference = toScaled(a) - toScaled(b);
  return difference === 0n ? 0 : difference > 0n ? 1 : -1;
}

function fromScaled(value: bigint): string {
  const digits = String(value < 0n ? -value : value).padStart(SCALE + 1, "0");
  const fraction = digits.slice(-SCALE).replace(/0+$/, "");
  return `${value < 0n ? "-" : ""}${digits.slice(0, -SCALE)}${fraction ? `.${fraction}` : ""}`;
}

export function addDecimals(...values: string[]): string {
  return fromScaled(values.reduce((total, value) => total + toScaled(value), 0n));
}

export function subtractDecimals(a: string, b: string): string {
  return fromScaled(toScaled(a) - toScaled(b));
}

export function minDecimal(a: string, b: string): string {
  return compareDecimals(a, b) <= 0 ? a : b;
}
