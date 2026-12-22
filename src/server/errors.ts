import type { ErrorCode } from "@/contracts/contract";

/** A failure the caller can understand. Anything else that is thrown becomes "internal". */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
