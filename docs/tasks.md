# Technical tasks

The work as it was split up, with how each part was checked. "Done" means built and verified as described. One person did this project.

## Backend

| Task | Accepted when | Checked by | Status |
| --- | --- | --- | --- |
| Rules for arithmetic, tax, matching, duplicates | Exact to the penny, no floats, tolerances in one file | `src/domain/*.test.ts` | Done |
| Agent loop with typed tools | Invalid calls are explained to the model, refusals are counted, 20 calls at most | `agent/run.test.ts` | Done |
| Claude API driver | Parallel calls, streaming, usage added up | Test against a local server | Done, not run against the real API |
| Recordings and replay | A replay gives the same answers as the original run | `recordings.test.ts` | Done |
| Approval on the server | Limits by role, two people for a new bank account, no way around it by calling the API | `posting.test.ts` | Done |
| Idempotent posting | One bill after a lost answer, a double click or a restart | `posting.test.ts` | Done |
| Audit log | Same transaction as the change, cannot be updated, pages do not skip or repeat | `workspace.test.ts` | Done |
| Private workspace per visitor | Isolated, expires, limited in number | `workspace.test.ts` | Done |
| MCP server | Read-only tools from the same definitions | `mcp.spec.ts`, SDK client over HTTP | Done |
| Production image | Builds and starts, migrations separate | Standalone server started without Docker | Image never built |

## Frontend

| Task | Accepted when | Checked by | Status |
| --- | --- | --- | --- |
| Values linked to the page | Works from page to field and back, at any size | `main-flow.spec.ts`, by eye | Done |
| Live and replayed runs | Order kept, reload resumes, always labelled | `invoice-state.test.ts`, `main-flow.spec.ts` | Done |
| Corrections | Shown at once, refused with a reason, focus returns | `main-flow.spec.ts` | Done |
| Review from the keyboard | Whole flow without a mouse, shortcuts can be switched off | `main-flow.spec.ts` | Done |
| Accessibility | No axe violations on any page or view, light and dark | `quality.spec.ts` | Done. No screen reader test |
| Phone layout | No sideways scrolling at 390 px, original visible next to each field | `quality.spec.ts`, by eye | Done |
| Script budget | Under 240 kB compressed | `quality.spec.ts` in CI | Done |

## Left out on purpose

- Uploading invoices: needs a key for every visitor and virus scanning.
- Real accounting integrations: each needs a vendor account. The adapter shows where they go.
- Sign-in: acting as three people shows the permissions better in a demo.
- Several pages, credit notes, part payments.
- Choosing another supplier or order by hand, and reopening a rejected invoice.
