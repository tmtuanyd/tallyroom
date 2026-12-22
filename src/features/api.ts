import type { z } from "zod";
import { errorBodySchema, type Contract, type ErrorCode } from "@/contracts/contract";

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | "offline",
    message: string,
  ) {
    super(message);
  }
}

type Arguments<P extends z.ZodObject, I extends z.ZodType> = { params: z.infer<P>; input: z.infer<I>; signal?: AbortSignal };

/** Sends a request described by a contract. Throws an ApiError with a message fit to show. */
export async function send<P extends z.ZodObject, I extends z.ZodType>(
  contract: Contract<P, I>,
  { params, input, signal }: Arguments<P, I>,
): Promise<Response> {
  const path = contract.path.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(String(params[name as keyof typeof params])));
  const isGet = contract.method === "GET";
  const query = isGet ? new URLSearchParams(input as Record<string, string>).toString() : "";
  const response = await fetch(query ? `${path}?${query}` : path, {
    method: contract.method,
    signal: signal ?? null,
    ...(isGet ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(input) }),
  }).catch((error: unknown) => {
    if (signal?.aborted) throw error;
    throw new ApiError("offline", "The server could not be reached. Check your connection and try again.");
  });
  if (response.ok) return response;
  const body = errorBodySchema.safeParse(await response.json().catch(() => null));
  throw body.success ? new ApiError(body.data.error.code, body.data.error.message) : new ApiError("internal", "Something went wrong. Try again.");
}

/** The server builds responses from the same contract, so they are typed here and not parsed a second time. */
export async function call<P extends z.ZodObject, I extends z.ZodType, O extends z.ZodType>(
  contract: Contract<P, I, O>,
  request: Arguments<P, I>,
): Promise<z.infer<O>> {
  return (await send(contract, request)).json() as Promise<z.infer<O>>;
}
