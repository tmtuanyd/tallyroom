import { expect, it } from "vitest";
import { findDuplicate } from "./duplicates";
import type { Bill } from "./types";

const bill: Bill = {
  supplierId: "SUP-101",
  invoiceNumber: "BL-20398",
  invoiceDate: "2026-11-24",
  currency: "GBP",
  grossMinor: 67_440,
  orderNumber: null,
  orderLines: [],
  invoiceId: null,
};
const candidate = { invoiceNumber: "X-1", invoiceDate: "2026-12-01", currency: "GBP" as const, grossMinor: 67_440 };

it.each(["BL 20398", "bl20398", "BL/203-98"])("recognises %s as the same number", (invoiceNumber) => {
  expect(findDuplicate({ ...candidate, invoiceNumber, grossMinor: 1 }, [bill])?.certainty).toBe("same_number");
});

it("suspects the same amount within the window, and only there", () => {
  expect(findDuplicate(candidate, [bill])?.certainty).toBe("same_amount");
  expect(findDuplicate({ ...candidate, invoiceDate: "2027-01-08" }, [bill])?.certainty).toBe("same_amount");
  expect(findDuplicate({ ...candidate, invoiceDate: "2027-01-09" }, [bill])).toBeNull();
  expect(findDuplicate({ ...candidate, currency: "EUR" }, [bill])).toBeNull();
});
