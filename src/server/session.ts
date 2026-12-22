import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { SESSION_COOKIE } from "@/session-cookie";
import { AppError } from "./errors";
import { findWorkspace, openWorkspace, type Workspace } from "./workspace";

/** For pages: opens the visitor's workspace, creating it on the first visit. Once per request. */
export const requireWorkspace = cache(async (): Promise<Workspace> => openWorkspace(await sessionToken(), clientAddress(await headers())));

/** For the API: a missing or expired workspace is an error, because the page in front of it is out of date. */
export async function currentWorkspace(): Promise<Workspace> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const workspace = token ? await findWorkspace(token) : null;
  if (!workspace) throw new AppError("workspace_expired", "This demo copy has expired. Reload the page to get a new one.");
  return workspace;
}

export async function sessionToken(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new Error("proxy.ts sets the session cookie before any page runs");
  return token;
}

/** Trusts the proxy in front of the app to set this header, as Vercel, Fly and Render do. */
export function clientAddress(requestHeaders: Headers): string {
  return requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
