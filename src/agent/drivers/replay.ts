import type { AgentDriver, DriverTask } from "../driver";
import type { Recording } from "../recording";

export type Pace = "instant" | "watchable";

/**
 * Repeats the tool calls of a recorded run. The tools themselves run again,
 * against the visitor's own data, so everything after the model's choices is real.
 */
export class ReplayDriver implements AgentDriver {
  readonly mode = "recorded";
  readonly model: string;

  constructor(
    private readonly recording: Recording,
    private readonly pace: Pace,
  ) {
    this.model = recording.model;
  }

  async drive({ callTool, signal }: DriverTask): Promise<{ usage: null }> {
    for (const { tool, input, waitedMs } of this.recording.steps) {
      if (this.pace === "watchable") await pause(shortened(waitedMs), signal);
      await callTool(tool, input);
    }
    return { usage: null };
  }
}

/** About ten times faster than the original, but slow enough to follow. */
function shortened(waitedMs: number): number {
  return Math.min(Math.max(waitedMs / 10, 350), 1100);
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)), { once: true });
  });
}
