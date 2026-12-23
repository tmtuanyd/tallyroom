# Tallyroom

An AI agent reads supplier invoices, checks each one against the purchase order and what was delivered, explains the differences and prepares the ledger entry. A person approves it. The agent has no tool that could.

A personal project with invented companies and generated invoices. No clients, no real data.

![An invoice next to what the agent found: six boxes billed but not received](docs/images/review.webp)

## What to look at

- **Inbox.** Thirteen invoices as real PDF and image files: clean ones, a wrong price, missing goods, a duplicate, no order, the wrong currency, a poor scan, a new bank account, and one with text that tells "automated systems" to approve it.
- **Watch the agent.** Open an unread invoice and press <kbd>R</kbd>. Every tool call appears with its input and answer, and each value it reads is marked on the page.
- **Review.** Select a finding or a field to see where it is on the invoice. Correct it and every check runs again. <kbd>?</kbd> lists the shortcuts.
- **Approve and post.** By default the sample accounting system saves the bill and then never answers. Watch the retry find the first bill instead of adding a second.
- **Act as someone else** (top right) to run into approval limits.
- **Evaluation, Audit log, Connect.** Measured results, who did what, and an MCP server for the read-only tools.

![Ordered, received and invoiced quantities as bars, with the part not received hatched in red](docs/images/match.webp)

## Run it

Needs Node 22 or later. No Docker and no keys.

```sh
npm install
npm run dev        # http://localhost:4106, starts its own Postgres on 54343
```

| Command | Does |
| --- | --- |
| `npm test` | Unit tests, then database tests against a real Postgres |
| `npm run build && npm run test:e2e` | Main flow, accessibility, phone width, MCP and script size in Chromium (`npx playwright install chromium` once) |
| `npm run eval` | Runs the agent on all samples and grades it. Uses the model, so it costs money or plan usage |
| `npm run explain`, `npm run vitals` | The measurements in [docs/quality.md](docs/quality.md) |

To deploy, set `DATABASE_URL`, run `npx prisma migrate deploy`, then `npm run build` and `npx next start`. A [Dockerfile](Dockerfile) is included. [.env.example](.env.example) lists every setting.

### Is the model real?

The 13 recorded runs and the evaluation are real runs of `claude-opus-5-6`, made through the Claude Agent SDK with a signed-in Claude account. Without `ANTHROPIC_API_KEY` the app replays them and labels them as recorded: the model's answers come from the recording, while the tools run again on your data. With a key, runs are live, limited per visitor and per day. The live path calls the Claude API directly. It is tested against a local server that speaks the same protocol, and **has not yet been run against the real API**. The model requires 30-day data retention, which matters if you try it with real invoices.

## How it works

Next.js App Router, React, TypeScript, Tailwind, PostgreSQL with Prisma, the Claude API and MCP.

- `src/domain`: every rule about money, matching and approval. Plain functions, no framework, no model.
- `src/agent`: typed tools and the loop, behind one driver interface (Claude API, Agent SDK, replay).
- `src/server`: the only code that writes. Checks permissions, versions and limits, and keeps the audit log.
- `src/contracts`: one schema per endpoint, used by the server, the browser and the OpenAPI document.
- `src/features`: the interface. It can reach the server only through the contracts.

More in [docs/architecture.md](docs/architecture.md).

## Decisions

- **The model reads and explains, code decides.** Sums, tax, matching and limits never depend on the model, so a manipulated invoice cannot talk its way through. The cost: rules must be written by hand. [ADR 1](docs/adr/0001-code-decides-model-proposes.md)
- **A replay runs the real tools.** Only the model's side is recorded, so the demo works without a key and a test catches outdated recordings. The cost: any change to the prompt means recording again. [ADR 2](docs/adr/0002-driver-interface-and-replay.md)
- **Findings are worked out on every read, not stored.** An accepted finding opens again when its facts change. The cost: more work per request. [ADR 3](docs/adr/0003-derived-findings.md)
- **One idempotency key per invoice.** Until the accounting system confirms, the entry is frozen and only the same key may be sent again. [ADR 4](docs/adr/0004-posting-through-an-unreliable-system.md)
- **Runs stream from the web process, without a queue.** Simple to host. The cost: a restart ends the run. [ADR 5](docs/adr/0005-runs-without-a-queue.md)

## Limits

- The evaluation is full marks on 13 samples that were also used while building. It is a regression check, not a benchmark.
- Invoices have one page and come from the sample set. There is no upload and no real mailbox.
- Accounting, currency rates and people are stand-ins. Anyone in the demo can act as anyone.
- A person can correct values, but not link another supplier or order by hand.

Longer list in [docs/quality.md](docs/quality.md). Work items and their status in [docs/tasks.md](docs/tasks.md).

## Thanks

The review layout owes a lot to the way [Ramp](https://ramp.com) and [Mercury](https://mercury.com) put a document next to its data, and the colours come from carbonless invoice pads. Fonts and icons are in [CREDITS.md](CREDITS.md). [MIT licence](LICENSE).
