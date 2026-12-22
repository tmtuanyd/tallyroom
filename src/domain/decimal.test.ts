import { describe, expect, it } from "vitest";
import { addDecimals, compareDecimals, convertMinor, fromMinor, multiplyToMinor, percentOf, subtractDecimals, toMinor } from "./decimal";

describe("decimal arithmetic", () => {
  it.each([
    ["1130.00", 113_000],
    ["0.9", 90],
    ["1.005", 101],
    ["-2.345", -235],
    ["7", 700],
  ])("turns %s into %i minor units", (text, minor) => expect(toMinor(text)).toBe(minor));

  it("round-trips amounts", () => {
    for (const minor of [0, 5, 99, 100, 123_456, -1, -10_050]) expect(toMinor(fromMinor(minor))).toBe(minor);
  });

  it("multiplies without floating point error", () => {
    // 1.15 * 3 is 3.4499999999999997 in floating point.
    expect(multiplyToMinor("3", "1.15")).toBe(345);
    expect(multiplyToMinor("3.5", "72.00")).toBe(25_200);
    expect(multiplyToMinor("1000", "0.0125")).toBe(1_250);
  });

  it("rounds a half away from zero", () => {
    expect(percentOf(1_250, "5")).toBe(63);
    expect(percentOf(-1_250, "5")).toBe(-63);
    expect(convertMinor(212_300, "0.8462")).toBe(179_648);
  });

  it("adds, subtracts and compares quantities", () => {
    expect(addDecimals("0.1", "0.2")).toBe("0.3");
    expect(subtractDecimals("18", "24")).toBe("-6");
    expect(compareDecimals("2.50", "2.5")).toBe(0);
  });

  it("refuses anything that is not a plain decimal", () => {
    for (const text of ["", "1,248.60", "1.248,60", "1e5", "£5", "NaN"]) expect(() => toMinor(text)).toThrow(RangeError);
  });
});
