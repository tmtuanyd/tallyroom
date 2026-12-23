# Architecture

## Context

An accounts payable team gets invoices by email. Before paying, somebody checks each one against the order and the delivery note, looks for duplicates and changed bank details, and types it into the accounting system. Tallyroom gives the reading, looking up and explaining to an agent, and keeps the decision with a person.

## Components

```mermaid
flowchart LR
  subgraph Browser
    UI[features: inbox, invoice, ledger, audit]
  end
  subgraph Server
    Proxy[proxy.ts: session, CSP, request id]
    Route[route.ts: validation, errors, logs]
    Services[review.ts, posting.ts, runs.ts]
    Domain[domain: assess, mayPost, buildEntry]
    Agent[agent: run.ts and typed tools]
    Mcp[mcp/server.ts]
  end
  UI -- contracts --> Proxy --> Route --> Services
  Services --> Domain
  Services --> Agent
  Agent --> Domain
  Agent --> Driver{AgentDriver}
  Driver --> Api[Claude API]
  Driver --> Replay[Recorded run]
  Driver -. recordings and evaluation only .-> Sdk[Agent SDK]
  Services --> Accounting[AccountingSystem adapter] --> Mock[MockAccounting]
  Client[Any MCP client] --> Mcp -- same lookup tools --> Agent
  Services --> Db[(PostgreSQL)]
```

ESLint enforces two borders: `domain` imports no framework, database or model code, and `features` cannot import `server`, `agent` or the database client.

## One invoice, start to finish

```mermaid
sequenceDiagram
  actor Person
  participant UI
  participant Runs as runs.ts
  participant Agent as Agent loop
  participant Review as review.ts
  participant Posting as posting.ts
  participant Books as Accounting system
  Person->>UI: Read it
  UI->>Runs: POST /runs
  Runs->>Agent: page image, typed tools
  loop up to 20 calls
    Agent-->>Runs: step, stored first
    Runs-->>UI: one JSON line
  end
  Agent-->>Runs: proposal
  Person->>Review: correct or accept, with a reason
  Review->>Review: lock, check version, check role, audit
  Person->>Posting: approve
  Posting->>Posting: transaction 1: mayPost, freeze entry and key
  Posting->>Books: post with the key, retry on failure
  Posting->>Posting: transaction 2: bill, status, audit
```

**Reading.** The driver decides which tool to call. `agent/run.ts` validates the input, runs the tool and records the step. Session tools keep the agent's working state in memory. Nothing reaches the invoice until the run ends with a proposal, so a failed run leaves it as it was. `submit_proposal` refuses "approve" while a check fails.

**Showing.** `getInvoiceDetail` loads the stored reading and applies `assess()` to it with the current records. The answer includes what this person may do and, if not, why. The interface shows that verdict and does not work out its own.

**Changing.** Every change sends the version it was based on. The server locks the row, compares, applies, and writes the audit event in the same transaction.

**Posting.** See [ADR 4](adr/0004-posting-through-an-unreliable-system.md).

## State in the browser

- Server state lives in the TanStack Query cache under one key per invoice. Each mutation answers with the complete invoice, which replaces the cached one unless it is older.
- A correction shows at once from the pending mutation, not from an edited cache, so a refusal needs no undo. Changes to one invoice run one after another.
- The open view is in the address (`?view=fields`). What is highlighted is local state, shared by the page image and the panels through place names such as `line-2`.
- A live run is a reducer over the event stream. After a reload the page polls the stored steps instead.

## Data

Each visitor owns a `Workspace`, and every row belongs to one through a cascading key. It is copied from the samples on the first visit and deleted after 24 hours. Money is stored as integer minor units, quantities and prices are exact decimals. Constraints the application could get wrong are in the database too: one bill per supplier and number, one running agent per invoice, one posting per invoice, and no updates to audit events.
