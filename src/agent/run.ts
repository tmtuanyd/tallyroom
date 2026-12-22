import { ZodError } from "zod";
import { DriverError, type AgentDriver, type ToolReply } from "./driver";
import { SYSTEM_PROMPT, TASK_PROMPT } from "./prompt";
import type { AgentFindings, AgentSession } from "./session";
import { LOOKUP_TOOLS } from "./tools/lookup";
import { SESSION_TOOLS } from "./tools/session";
import { ToolError, ToolRefusal, type JsonObject, type Tool } from "./tools/tool";
import { costUsd, type RunMetrics } from "./usage";

const MAX_TOOL_CALLS = 20;

export interface AgentStep {
  index: number;
  tool: string;
  input: JsonObject;
  output: JsonObject;
  outcome: "ok" | "error" | "refused";
  durationMs: number;
}

export type StepListener = {
  onStart?(step: Pick<AgentStep, "index" | "tool">): void;
  onFinish?(step: AgentStep): Promise<void> | void;
};

export interface AgentRunResult {
  findings: AgentFindings;
  steps: AgentStep[];
  /** Null when the driver did not call a model. */
  metrics: RunMetrics | null;
}

export const AGENT_TOOLS: Tool<AgentSession>[] = [
  ...SESSION_TOOLS,
  ...LOOKUP_TOOLS.map((tool) => ({ ...tool, run: (input: unknown, { records }: AgentSession) => tool.run(input, records) })),
];

export async function runAgent(
  driver: AgentDriver,
  session: AgentSession,
  { onStart, onFinish }: StepListener,
  signal: AbortSignal,
): Promise<AgentRunResult> {
  const startedAt = performance.now();
  const steps: AgentStep[] = [];
  let calls = 0;

  async function callTool(name: string, rawInput: unknown): Promise<ToolReply> {
    signal.throwIfAborted();
    const index = calls++;
    if (index >= MAX_TOOL_CALLS) throw new DriverError(`Stopped after ${MAX_TOOL_CALLS} steps without a proposal.`);
    onStart?.({ index, tool: name });
    const began = performance.now();
    const { reply, outcome } = await attempt(session, name, rawInput);
    const step: AgentStep = {
      index,
      tool: name,
      input: isObject(rawInput) ? rawInput : {},
      output: reply.ok ? reply.result.data : { message: reply.message },
      outcome,
      durationMs: Math.round(performance.now() - began),
    };
    steps.push(step);
    await onFinish?.(step);
    return reply;
  }

  const { usage } = await driver.drive({ system: SYSTEM_PROMPT, prompt: TASK_PROMPT, tools: AGENT_TOOLS, callTool, signal });
  if (!session.state.proposal) throw new DriverError("The agent stopped without a proposal.");
  return {
    findings: session.state,
    steps: steps.toSorted((a, b) => a.index - b.index),
    metrics: usage && { durationMs: Math.round(performance.now() - startedAt), costUsd: costUsd(usage), usage },
  };
}

async function attempt(
  session: AgentSession,
  name: string,
  rawInput: unknown,
): Promise<{ reply: ToolReply; outcome: AgentStep["outcome"] }> {
  const tool = AGENT_TOOLS.find((candidate) => candidate.name === name);
  // A tool that was never offered is an attempt to go outside the job, not a typing mistake.
  if (!tool) return { reply: { ok: false, message: `There is no tool called ${name}.` }, outcome: "refused" };
  try {
    return { reply: { ok: true, result: await tool.run(rawInput, session) }, outcome: "ok" };
  } catch (error) {
    if (error instanceof ZodError) {
      const problems = error.issues.slice(0, 8).map(({ path, message }) => `${path.join(".") || "input"}: ${message}`);
      return { reply: { ok: false, message: `The input is not valid. ${problems.join("; ")}` }, outcome: "error" };
    }
    if (error instanceof ToolRefusal) return { reply: { ok: false, message: error.message }, outcome: "refused" };
    if (error instanceof ToolError) return { reply: { ok: false, message: error.message }, outcome: "error" };
    throw error;
  }
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
