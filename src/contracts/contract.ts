import { z } from "zod";

/** Every failure the API can report, with its HTTP status. */
export const ERROR_STATUS = {
  invalid_request: 400,
  workspace_expired: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  internal: 500,
  busy: 503,
} as const;
export type ErrorCode = keyof typeof ERROR_STATUS;

export const errorBodySchema = z.object({
  error: z.object({
    code: z.enum(Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]]),
    message: z.string(),
    requestId: z.string(),
  }),
});

/**
 * One endpoint: what goes in, what comes out, how it can fail. The route
 * handler, the browser client and the OpenAPI document are all derived from it.
 */
export interface Contract<
  Params extends z.ZodObject = z.ZodObject,
  Input extends z.ZodType = z.ZodType,
  Output extends z.ZodType = z.ZodType,
> {
  method: "GET" | "POST" | "PUT" | "PATCH";
  /** With `{name}` placeholders, as in OpenAPI. */
  path: string;
  summary: string;
  params: Params;
  /** JSON body, or the query string for GET. */
  input: Input;
  output: Output;
  errors: ErrorCode[];
}

export function defineContract<Params extends z.ZodObject, Input extends z.ZodType, Output extends z.ZodType>(
  contract: Contract<Params, Input, Output>,
): Contract<Params, Input, Output> {
  return contract;
}

export const noParams = z.object({});
export const noInput = z.object({});
