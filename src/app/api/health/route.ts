import { db } from "@/server/db";
import { log } from "@/server/log";

/** For the platform's health check: can this instance reach its database? */
export async function GET(): Promise<Response> {
  try {
    await db().$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch (error) {
    log.error({ err: error }, "health check failed");
    return Response.json({ status: "database unreachable" }, { status: 503 });
  }
}
