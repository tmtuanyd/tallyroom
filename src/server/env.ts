import "server-only";
import { z } from "zod";

const environmentSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Optional. Without it the agent replays recorded runs. */
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  LIVE_RUNS_PER_VISITOR: z.coerce.number().int().min(0).default(5),
  LIVE_RUNS_PER_DAY: z.coerce.number().int().min(0).default(60),
  WORKSPACES_PER_IP_HOUR: z.coerce.number().int().min(1).default(30),
  WORKSPACE_LIMIT: z.coerce.number().int().min(1).default(2000),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
});

let parsed: z.infer<typeof environmentSchema> | null = null;

/** Read on first use, not on import, so that building the app needs no database. */
export function env() {
  parsed ??= environmentSchema.parse(process.env);
  return parsed;
}
