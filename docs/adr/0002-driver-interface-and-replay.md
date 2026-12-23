# 2. A driver interface, and replays that run the real tools

**Problem.** The public demo has to work without a key, must not invent results, and should not cost money for each visitor. Development needed the model through a Claude account, while a deployment needs the API.

**Options**

1. Store finished results and show them.
2. Record whole runs, including tool answers, and play them back.
3. Record only what the model asked for, and run the tools again.

**Choice.** Option 3, behind `AgentDriver` with three implementations: Claude API, Agent SDK and replay. The replay goes through the same loop, validation and database as a live run. A test replays every recording and compares each answer with the original. Another fails when the prompt or a tool definition no longer matches the recording.

**Costs.** Any change to the prompt or tools means recording all 13 runs again. A replay makes the same calls even if a visitor's data has changed, so its explanation can be out of date after posting a related bill. The findings are not, because they come from code. The two model drivers can differ in small ways, and only the Agent SDK one has been used with the real model.

**Revisit** when invoices can be uploaded: those have no recording, so a key becomes a requirement.
