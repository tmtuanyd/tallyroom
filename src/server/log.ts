import "server-only";
import pino from "pino";

/** One JSON object per line. Field values from invoices are never logged, only ids. */
export const log = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { app: "tallyroom" },
  redact: ["*.token", "*.authorization"],
});
export type Log = pino.Logger;
