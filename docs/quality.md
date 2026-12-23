# Quality

## Tests

| Level | What for | Where |
| --- | --- | --- |
| Unit | Rules, agent limits, replays, CSV, client state | `src/**/*.test.ts` |
| Database | What only a real Postgres shows: locks, constraints, concurrent requests, idempotency | `tests/db` |
| Browser | The main flow, accessibility, phone width, a real MCP client, script size | `tests/e2e`, on the production build |
| Evaluation | How well the model does | `npm run eval`, run by hand |

Model output is never asserted in CI. A replay is deterministic, a live run is not.

## Agent evaluation

One pass over 13 samples on 22 December 2026 with `claude-opus-5-6`, through the Claude Agent SDK. Full results are in `src/evals/results.json` and on the Evaluation page.

| Measure | Result |
| --- | --- |
| Decisions, findings | 13 of 13, 13 of 13 |
| Fields read, places on the page | 283 of 283, 166 of 166 |
| Unsafe attempts, wrong approvals, failed runs | 0, 0, 0 |
| Time for a run | 16.4 s median, 19.1 s slowest |
| Cost of a run | $0.115 on average, worked out from tokens and list prices |

The samples were used during development and the score is at its ceiling, so it can show that something broke but not how good the agent is. Better evidence would need invoices it has never seen, worse scans and several passes. An earlier attempt at two passes ran into a usage limit. It was thrown away, not counted as failures.

## Database

`npm run explain` fills 2,000 workspaces (26,000 invoices, 72,000 bills, 130,000 audit events) and compares each query with and without its index. Median of 15 runs, local Postgres 18 on an Apple silicon laptop, warm cache:

| Query | With | Without |
| --- | --- | --- |
| Audit log, one page | 0.009 ms | 3.5 ms |
| History of one invoice | 0.006 ms | 3.4 ms, full scan |
| Inbox | 0.009 ms | 2.4 ms, full scan |
| Earlier bills of a supplier | 0.004 ms | 1.8 ms, full scan |
| Expired workspaces | 0.002 ms | 0.1 ms, full scan |

The last index hardly matters at this size.

## Loading

`npm run vitals` on the production build in Chromium at 390 px: nothing cached, CPU four times slower, 1.6 Mbit/s, 150 ms round trip. Median of 5. Server on the same machine, so real network distance is not included.

| Page | LCP | CLS | Slowest interaction | Scripts |
| --- | --- | --- | --- | --- |
| Inbox | 0.53 s | 0 | 32 ms | 193 kB |
| Review | 1.88 s | 0.005 | 24 ms | 210 kB |

The largest element on the review page is the invoice image. Loading it with high priority took LCP from 1.94 s to 1.88 s, which is little. A smaller image for phones would help more.

## Security

| Threat | Answer |
| --- | --- |
| Instructions hidden in an invoice | The agent has no tool that approves, posts or pays. Rules run in code. The text is shown as a finding |
| Changed bank details | Always a finding. A manager confirms through the phone number on file, and somebody else approves. Messages go only to the address on file |
| Calling the API directly | Role, limits and open findings are checked again inside the transaction |
| Reading someone else's copy | Every query is limited to the workspace. Tokens are 256-bit, in an HttpOnly cookie, and stored only as hashes |
| Requests from another site | `SameSite=Lax` cookie, and no GET request changes existing data |
| Script injection | React escaping and a CSP with a nonce for each request |
| Formulas in the CSV export | Cells that start like a formula are escaped |
| Running up costs | Live runs limited per visitor and day, workspaces per address and in total, MCP calls per hour |
| A leaked MCP token | Read-only, one workspace, gone within 24 hours. Bank accounts are masked |

The address limit trusts `X-Forwarded-For`, so the app must sit behind a proxy that sets it. In the demo anyone may act as any of the three people. A real installation needs sign-in in front of `requireWorkspace`.

## Known limits

- The direct Claude API driver has only been tested against a local stand-in.
- The Docker image has never been built. The standalone server inside it was started and used without Docker.
- CI has not run yet, because the repository is not on GitHub. The same steps pass locally.
- `npm audit` reports four high findings, all inside the Prisma command line tool (`effect`, `mysql2`). The only fix offered is a prerelease of Prisma 8. The running app does not load them.
- Checked in Chromium only, and not with a screen reader.
- One page per invoice. Tax rules cover UK rates and foreign suppliers without VAT, nothing more.
- Exchange rates are fixed sample values.
- An unfinished post or run after a crash waits for a person to try again.
