# 4. Posting through a system that may not answer

**Problem.** The accounting system can save a bill and lose the answer. Trying again may pay twice, not trying may pay never. A database transaction cannot include a remote system.

**Options**

1. Call it inside the transaction.
2. Try once and ask a person to check.
3. Commit the intent first, send it with an idempotency key, then record the outcome.

**Choice.** Option 3, in three steps. A transaction checks the approval, stores the entry with its key and sets `POSTING`. The call happens outside any transaction, with a time limit and up to four attempts. A second transaction records the bill. The key belongs to the invoice, not to the click. If no answer comes, the invoice is `POST_FAILED`, its content is frozen, and the only way forward is the same entry with the same key.

**Costs.** It depends on the other system honouring keys. For one that does not, the adapter would have to search for the bill before sending it again. A frozen invoice cannot be corrected, which people may find annoying. A process that dies while posting leaves `POSTING`, which can be tried again after a minute but not by itself.

**Revisit** with a real integration, where a background worker should pick up what was left over.
