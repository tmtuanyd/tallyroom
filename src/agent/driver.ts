import type { ToolResult, ToolSpec } from "./tools/tool";
import type { Usage } from "./usage";

export type ToolReply = { ok: true; result: ToolResult } | { ok: false; message: string };

export interface DriverTask {
  system: string;
  prompt: string;
  tools: ToolSpec[];
  /** Runs one tool call. Never throws for a mistake by the model: that comes back as `ok: false`. */
  callTool(name: string, input: unknown): Promise<ToolReply>;
  signal: AbortSignal;
}

/**
 * Whatever decides which tool to call next: the Claude API, the Agent SDK, or a
 * recording. The driver owns the conversation. Tools, rules and limits stay on
 * our side of `callTool`, so they are the same whichever driver is used.
 */
export interface AgentDriver {
  readonly mode: "live" | "recorded";
  readonly model: string;
  drive(task: DriverTask): Promise<{ usage: Usage | null }>;
}

export class DriverError extends Error {}

/** The model could not be reached or refused to serve us. Says nothing about how well the agent works. */
export class ModelUnavailableError extends DriverError {}
