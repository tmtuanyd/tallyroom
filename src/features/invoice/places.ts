import type { InvoiceDetail, ReviewFinding } from "@/contracts/invoice";
import { HEADER_FIELDS, type Box, type Extraction } from "@/domain/types";

/**
 * Names for the places on the page that something refers to: a header field
 * ("netTotal"), a line ("line-2") or a passage ("instruction-1"). Panels and
 * page highlight each other by these names.
 */
export type Place = string;

export function placesOf(extraction: Extraction): { place: Place; box: Box }[] {
  const { header, lines, embeddedInstructions } = extraction;
  return [
    ...HEADER_FIELDS.flatMap((field) => {
      const { box } = header[field];
      return box ? [{ place: field, box }] : [];
    }),
    ...lines.map(({ box }, index) => ({ place: `line-${index + 1}`, box })),
    ...embeddedInstructions.map(({ box }, index) => ({ place: `instruction-${index + 1}`, box })),
  ];
}

export function placesOfFinding(finding: ReviewFinding, extraction: Extraction): Place[] {
  if (finding.code === "EMBEDDED_INSTRUCTIONS") return extraction.embeddedInstructions.map((_, index) => `instruction-${index + 1}`);
  return [...(finding.line === null ? [] : [`line-${finding.line}`]), ...finding.fields];
}

export function problemPlaces({ extraction, findings }: InvoiceDetail): Set<Place> {
  if (!extraction) return new Set();
  return new Set(findings.filter(({ clearance }) => !clearance).flatMap((finding) => placesOfFinding(finding, extraction)));
}
