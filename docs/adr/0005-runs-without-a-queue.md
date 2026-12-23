# 5. Agent runs stream from the web process

**Problem.** A run takes 15 to 20 seconds and people should see each step.

**Options**

1. A job queue with workers, and the browser listening through server-sent events or a websocket.
2. Run it in the request and answer with one JSON event per line.

**Choice.** Option 2. A run is started by a person who is watching, and one Postgres is all the demo needs. Each step is saved before it is announced, so a reload finds the run and follows it by polling. Leaving the page does not stop it. A partial unique index allows one run per invoice, whatever the number of web processes.

**Costs.** A deploy or crash ends the run. The invoice can be read again after three and a half minutes. The host must allow requests of up to three minutes.

**Revisit** when invoices are read as they arrive, with nobody watching. That needs a queue, and the loop in `agent/run.ts` can move into a worker unchanged.
