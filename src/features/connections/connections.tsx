import type { ReactNode } from "react";
import { PageBody, PageHeading } from "@/features/ui/page-heading";
import { CopyBlock } from "./copy-block";

export interface PublishedTool {
  name: string;
  title: string;
  description: string;
}

export function Connections({ origin, token, tools }: { origin: string; token: string; tools: PublishedTool[] }) {
  const url = `${origin}/api/mcp`;
  return (
    <PageBody>
      <PageHeading
        title="Connections"
        lead="Let another assistant look things up in your copy of the records. It gets the same lookup tools as the agent here, and nothing that could approve, post or write to a supplier."
      />
      <div className="grid gap-x-14 gap-y-10 xl:grid-cols-2">
        <Part title="Connect an MCP client">
          <p className="mb-4 text-soft">
            For any client that speaks Streamable HTTP. The token opens your demo copy only, for reading only, and stops working when the copy is deleted.
          </p>
          <div className="grid gap-4">
            <CopyBlock label="Address" text={url} />
            <CopyBlock label="Token" text={token} isSecret />
            <CopyBlock label="Command for Claude Code" text={`claude mcp add --transport http tallyroom ${url} --header "Authorization: Bearer ${token}"`} isSecret />
          </div>
        </Part>
        <Part title="What it can ask">
          <ul className="border-t border-line">
            {tools.map(({ name, title, description }) => (
              <li key={name} className="border-b border-line py-3">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-semibold">{title}</span> <code className="text-sm text-faint">{name}</code>
                </p>
                <p className="mt-0.5 text-soft">{description}</p>
              </li>
            ))}
          </ul>
        </Part>
        <Part title="HTTP API">
          <p className="text-soft">
            This interface uses the same API you can read about in the{" "}
            <a href="/api/openapi.json" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              OpenAPI document
            </a>
            . It is generated from the schemas that check every request, so it cannot fall behind.
          </p>
        </Part>
        <Part title="Accounting system">
          <p className="text-soft">
            The one here is a stand-in with its own tables and its own faults. A real one would be another class with one method, <code>postBill</code>. The
            retries, the key and the record of attempts stay the same.
          </p>
        </Part>
      </div>
    </PageBody>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="mb-2 text-lg">{title}</h2>
      {children}
    </section>
  );
}
