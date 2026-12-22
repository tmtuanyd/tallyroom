import { describe, expect, it } from "vitest";
import { factsFor } from "../../tests/helpers";
import { mayClear, mayPost, type Clearance } from "./approval";
import { assess } from "./assess";
import { buildEntry } from "./entry";
import { PEOPLE } from "./people";

const [clerk, manager, controller] = PEOPLE;

function situation(sampleId: string, clearances: Clearance[] = []) {
  const facts = factsFor(sampleId);
  return { status: "IN_REVIEW" as const, findings: assess(facts).findings, entry: buildEntry(facts, []), clearances };
}

function accept(sampleId: string, actorId: string): Clearance[] {
  return situation(sampleId).findings.map(({ key, fingerprint }) => ({ findingKey: key, fingerprint, actorId, note: "Agreed by phone" }));
}

describe("mayPost", () => {
  it("holds each role to its limit", () => {
    expect(mayPost({ actor: clerk, ...situation("mixed-vat-produce") }).allowed).toBe(true);
    expect(mayPost({ actor: clerk, ...situation("clean-linen") })).toMatchObject({ allowed: false, reason: expect.stringContaining("finance manager") });
    expect(mayPost({ actor: manager, ...situation("clean-linen") }).allowed).toBe(true);
    expect(mayPost({ actor: manager, ...situation("large-ovens") }).allowed).toBe(false);
    expect(mayPost({ actor: controller, ...situation("large-ovens") }).allowed).toBe(true);
  });

  it("refuses while a finding is open, whoever asks", () => {
    expect(mayPost({ actor: controller, ...situation("price-coffee") })).toEqual({ allowed: false, reason: "1 finding is still open." });
    expect(mayPost({ actor: controller, ...situation("price-coffee", accept("price-coffee", "tom")) }).allowed).toBe(true);
  });

  it("does not carry an acceptance over to different facts", () => {
    const stale = accept("price-coffee", "tom").map((clearance) => ({ ...clearance, fingerprint: "14.20|17.90|60" }));
    expect(mayPost({ actor: controller, ...situation("price-coffee", stale) }).allowed).toBe(false);
  });

  it("needs a second person after a bank account was verified", () => {
    const cleared = situation("bank-refrigeration", accept("bank-refrigeration", manager.id));
    expect(mayPost({ actor: manager, ...cleared })).toMatchObject({ allowed: false, reason: expect.stringContaining("someone else") });
    expect(mayPost({ actor: controller, ...cleared }).allowed).toBe(true);
  });

  it.each(["NEW", "READING", "POSTING", "POST_FAILED", "POSTED", "REJECTED"] as const)("refuses in status %s", (status) => {
    expect(mayPost({ actor: controller, ...situation("clean-linen"), status }).allowed).toBe(false);
  });
});

describe("mayClear", () => {
  it.each([
    ["price-coffee", clerk, false],
    ["price-coffee", manager, true],
    ["quantity-packaging", manager, false],
    ["quantity-packaging", controller, true],
    ["bank-refrigeration", clerk, false],
    ["duplicate-linen", controller, false],
    ["arithmetic-cleaning", controller, false],
    ["currency-tableware", controller, false],
  ] as const)("%s by %o: %s", (sampleId, actor, allowed) => {
    const [finding] = situation(sampleId).findings;
    if (!finding) throw new Error("Expected a finding");
    expect(mayClear(actor, finding, "IN_REVIEW").allowed).toBe(allowed);
  });
});
