import { describe, expect, it } from "vitest";
import { SAMPLE_INVOICES } from "@/samples/invoices";
import { factsFor } from "../../tests/helpers";
import { assess } from "./assess";
import { buildEntry, isBalanced } from "./entry";

describe("assess", () => {
  it.each(SAMPLE_INVOICES)("$scenario ($id): finds exactly what is wrong", ({ id, expected }) => {
    const codes = assess(factsFor(id)).findings.map(({ code }) => code);
    expect(codes.toSorted()).toEqual(expected.findings.toSorted());
  });

  it("puts a figure on a price difference", () => {
    const [finding] = assess(factsFor("price-coffee")).findings;
    expect(finding).toMatchObject({ line: 1, atStakeMinor: 10_200, rule: { kind: "accept", role: "manager" } });
  });

  it("puts a figure on goods that never arrived", () => {
    const [finding] = assess(factsFor("quantity-packaging")).findings;
    expect(finding).toMatchObject({ line: 1, atStakeMinor: 18_900, rule: { kind: "accept", role: "controller" } });
  });

  it("does not report an invoice as a duplicate of its own posted bill", () => {
    const facts = factsFor("clean-linen");
    const own = {
      supplierId: "SUP-101",
      invoiceNumber: "BL-20455",
      invoiceDate: "2026-12-10",
      currency: "GBP" as const,
      grossMinor: 198_840,
      orderNumber: "PO-7012",
      orderLines: [{ lineNo: 1, quantity: "40" }],
      invoiceId: facts.invoiceId,
    };
    expect(assess({ ...facts, bills: [...facts.bills, own] }).findings).toEqual([]);
  });

  it("counts goods that an earlier invoice already billed", () => {
    const facts = factsFor("clean-linen");
    const partial = {
      supplierId: "SUP-101",
      invoiceNumber: "BL-20440",
      invoiceDate: "2026-12-05",
      currency: "GBP" as const,
      grossMinor: 22_200,
      orderNumber: "PO-7012",
      orderLines: [{ lineNo: 1, quantity: "10" }],
      invoiceId: null,
    };
    const { findings } = assess({ ...facts, bills: [...facts.bills, partial] });
    expect(findings).toMatchObject([{ code: "QUANTITY_ABOVE_RECEIVED", line: 1, atStakeMinor: 18_500 }]);
  });

  it("reports a missing total instead of treating it as zero", () => {
    const facts = factsFor("clean-linen");
    facts.extraction.header.grossTotal.value = null;
    const codes = assess(facts).findings.map(({ code }) => code);
    expect(codes).toEqual(["FIELD_MISSING"]);
  });

  it("changes the fingerprint when the facts change", () => {
    const before = assess(factsFor("bank-refrigeration")).findings[0];
    const facts = factsFor("bank-refrigeration");
    facts.extraction.header.bankAccount.value = "00-00-62 11111111";
    const after = assess(facts).findings[0];
    expect(after?.key).toBe(before?.key);
    expect(after?.fingerprint).not.toBe(before?.fingerprint);
  });
});

describe("buildEntry", () => {
  it.each(SAMPLE_INVOICES.filter(({ expected }) => expected.decision === "approve"))(
    "$id: balances to the penny in sterling",
    ({ id }) => {
      const entry = buildEntry(factsFor(id), []);
      expect(entry && isBalanced(entry)).toBe(true);
    },
  );

  it("refuses to hide a total that does not add up", () => {
    const entry = buildEntry(factsFor("arithmetic-cleaning"), []);
    expect(entry && isBalanced(entry)).toBe(false);
  });

  it("converts euros and codes each line to the account on the order", () => {
    const entry = buildEntry(factsFor("euro-wine"), []);
    expect(entry?.baseGrossMinor).toBe(179_648);
    expect(entry?.lines.map(({ accountCode }) => accountCode)).toEqual(["5020", "6410", "2100"]);
  });

  it("ignores a suggested account that is not an expense account", () => {
    const entry = buildEntry(factsFor("no-order-lift"), [
      { invoiceLine: 1, accountCode: "2100" },
      { invoiceLine: 2, accountCode: "6210" },
      { invoiceLine: 3, accountCode: "6210" },
    ]);
    expect(entry?.lines.map(({ accountCode }) => accountCode)).toEqual(["6990", "6210", "2200", "2100"]);
  });
});
