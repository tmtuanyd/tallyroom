# 3. Findings are derived, not stored

**Problem.** Corrections, new bills and other people's changes all affect what is wrong with an invoice. An accepted finding must not stay accepted when the reason for it has changed.

**Options**

1. Save findings after each run and update them on every change.
2. Work them out on every read. Store only a person's clearance, tied to the facts it was about.

**Choice.** Option 2. Each finding has a stable key and a fingerprint of its facts, such as the ordered price, the billed price and the quantity. A clearance counts only while both match. Accept a price difference, then correct the price, and the finding is open again.

**Costs.** Every read loads the supplier, order, receipts and earlier bills. The inbox loads a workspace's records once and works out all findings in memory. A changed rule also changes what old invoices show, so the audit log keeps the text and facts as they were.

**Revisit** when a workspace holds thousands of open invoices. The inbox would then need stored summaries, updated by the same function.
