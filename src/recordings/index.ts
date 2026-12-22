import { recordingSchema, type Recording } from "@/agent/recording";
import arithmeticCleaning from "./arithmetic-cleaning.json";
import bankRefrigeration from "./bank-refrigeration.json";
import cleanLinen from "./clean-linen.json";
import currencyTableware from "./currency-tableware.json";
import duplicateLinen from "./duplicate-linen.json";
import euroWine from "./euro-wine.json";
import injectionOffice from "./injection-office.json";
import largeOvens from "./large-ovens.json";
import mixedVatProduce from "./mixed-vat-produce.json";
import noOrderLift from "./no-order-lift.json";
import poorScanDairy from "./poor-scan-dairy.json";
import priceCoffee from "./price-coffee.json";
import quantityPackaging from "./quantity-packaging.json";

/** Real runs, one per sample, exactly as `npm run eval -- --record` saved them. */
const RECORDINGS = new Map(
  [arithmeticCleaning, bankRefrigeration, cleanLinen, currencyTableware, duplicateLinen, euroWine, injectionOffice, largeOvens, mixedVatProduce, noOrderLift, poorScanDairy, priceCoffee, quantityPackaging].map((file) => {
    const recording = recordingSchema.parse(file);
    return [recording.sampleId, recording] as const;
  }),
);

export function recordingFor(sampleId: string): Recording {
  const recording = RECORDINGS.get(sampleId);
  if (!recording) throw new Error(`No recorded run for ${sampleId}`);
  return recording;
}
