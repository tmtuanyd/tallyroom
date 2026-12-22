import "server-only";
import { db } from "./db";

const HOUR = 3_600_000;
export const WINDOW = { hour: HOUR, day: 24 * HOUR } as const;

/**
 * Takes one from a fixed-window allowance and says whether it was available.
 * A single statement, so parallel requests cannot both take the last one.
 */
export async function takeAllowance(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (limit === 0) return false;
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const rows = await db().$queryRaw<{ count: number }[]>`
    INSERT INTO "UsageCounter" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "UsageCounter"."count" + 1
    WHERE "UsageCounter"."count" < ${limit}
    RETURNING "count"`;
  return rows.length === 1;
}
