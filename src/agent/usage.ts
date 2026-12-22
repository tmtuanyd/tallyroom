import { z } from "zod";

export const AGENT_MODEL = "claude-opus-5-6";

export const usageSchema = z.object({
  inputTokens: z.number(),
  outputTokens: z.number(),
  cacheReadTokens: z.number(),
  cacheWrite5mTokens: z.number(),
  cacheWrite1hTokens: z.number(),
});
export type Usage = z.infer<typeof usageSchema>;

export const runMetricsSchema = z.object({ durationMs: z.number(), costUsd: z.number(), usage: usageSchema });
export type RunMetrics = z.infer<typeof runMetricsSchema>;

/** Published prices for the model above, in US dollars per million tokens. */
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8 };

export function costUsd(usage: Usage): number {
  const millionths =
    usage.inputTokens * PRICE.input +
    usage.outputTokens * PRICE.output +
    usage.cacheReadTokens * PRICE.cacheRead +
    usage.cacheWrite5mTokens * PRICE.cacheWrite5m +
    usage.cacheWrite1hTokens * PRICE.cacheWrite1h;
  return millionths / 1_000_000;
}
