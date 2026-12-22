import type { Metadata } from "next";
import { headers } from "next/headers";
import { LOOKUP_TOOLS } from "@/agent/tools/lookup";
import { Connections } from "@/features/connections/connections";
import { requireWorkspace, sessionToken } from "@/server/session";
import { mcpTokenFor } from "@/server/workspace";

export const metadata: Metadata = { title: "Connections" };

export default async function ConnectionsPage() {
  await requireWorkspace();
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return (
    <Connections
      origin={`${protocol}://${host}`}
      token={mcpTokenFor(await sessionToken())}
      tools={LOOKUP_TOOLS.map(({ name, title, description }) => ({ name, title, description }))}
    />
  );
}
