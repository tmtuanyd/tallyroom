# 1. Code decides, the model proposes

**Problem.** Invoices come from outside and can contain anything, including text written for the agent. Models also make arithmetic mistakes that look convincing.

**Options**

1. Ask the model for a verdict and trust it above a confidence threshold.
2. Let the model call `approve` and `post`, with instructions about when.
3. Let the model read, look up and explain. Apply every rule in code. Offer no tool that posts, pays or writes to a supplier.

**Choice.** Option 3. `domain/assess.ts` is the only place that decides whether something is wrong, and the agent, the review page and the approval check all call it. A proposal to approve is refused while any check fails. `mayPost` runs on the server inside the posting transaction and does not look at the proposal at all.

**Costs.** Each rule has to be written and tested by hand, and problems outside them reach the person only as text in the explanation. The model still controls what it reads: a wrong number that adds up everywhere is not caught by a rule. That is why each value links to its place on the page.

**Revisit** when a rule is wanted that only a model can judge. It should then become a finding a person has to clear, never one that clears itself.
