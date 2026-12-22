import { z } from "zod";

export type JsonObject = Record<string, unknown>;

/** What a model or an MCP client is told about a tool. */
export interface ToolSpec {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject;
}

export interface Tool<Context> extends ToolSpec {
  /** Validates the input first, and throws a ZodError when it does not fit. */
  run(input: unknown, context: Context): Promise<ToolResult>;
}

export interface ToolResult {
  data: JsonObject;
  image?: { base64: string; mediaType: "image/webp" };
}

export function defineTool<Input extends z.ZodObject, Context>(
  tool: Omit<ToolSpec, "input"> & {
    input: Input;
    run(input: z.infer<Input>, context: Context): Promise<ToolResult>;
  },
): Tool<Context> {
  return { ...tool, run: async (input, context) => tool.run(tool.input.parse(input), context) };
}

export function inputJsonSchema(tool: ToolSpec): { type: "object"; [key: string]: unknown } {
  const { $schema: _, ...schema } = z.toJSONSchema(tool.input);
  return { ...schema, type: "object" };
}

/** The model asked for something that does not make sense. It can read this and try again. */
export class ToolError extends Error {}

/** The model asked for something policy does not allow. Counted and logged as such. */
export class ToolRefusal extends Error {}
