import { expect, it } from "vitest";
import { csvRow } from "./csv";

it("quotes separators and defuses formulas, but leaves amounts alone", () => {
  expect(csvRow([{ text: 'Tolley, "Marsh"' }, { text: "=HYPERLINK(1)" }, { text: "-7" }, { amount: "-7.00" }])).toBe(
    `"Tolley, ""Marsh""",'=HYPERLINK(1),'-7,-7.00`,
  );
});
