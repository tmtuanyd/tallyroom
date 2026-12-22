import { createHash } from "node:crypto";
import { z } from "zod";
import { SYSTEM_PROMPT, TASK_PROMPT } from "./prompt";
import { AGENT_TOOLS } from "./run";
import { inputJsonSchema } from "./tools/tool";
import { runMetricsSchema } from "./usage";

const jsonObjectSchema = z.record(z.string(), z.unknown());

export const recordingSchema = z.object({
  sampleId: z.string(),
  model: z.string(),
  /** How the model was reached. */
  via: z.enum(["claude-api", "claude-agent-sdk"]),
  recordedAt: z.iso.datetime(),
  /** Identifies the prompt and tool definitions the run used. */
  promptHash: z.string(),
  metrics: runMetricsSchema,
  steps: z.array(
    z.object({
      tool: z.string(),
      input: jsonObjectSchema,
      output: jsonObjectSchema,
      outcome: z.enum(["ok", "error", "refused"]),
      /** Time since the previous step finished: the model reading and thinking. */
      waitedMs: z.number(),
    }),
  ),
});
export type Recording = z.infer<typeof recordingSchema>;

export function promptHash(): string {
  const definitions = AGENT_TOOLS.map((tool) => [tool.name, tool.description, inputJsonSchema(tool)]);
  return createHash("sha256").update(JSON.stringify([SYSTEM_PROMPT, TASK_PROMPT, definitions])).digest("hex").slice(0, 16);
}
