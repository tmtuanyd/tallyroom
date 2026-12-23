import { actAs, expect, openInvoice, test } from "./support";

test("an invoice is read, held, verified by one person and posted once by another", async ({ page }) => {
  await openInvoice(page, "sales@quillfeather-office.example");

  await test.step("the agent reads it while you watch", async () => {
    await page.keyboard.press("r");
    await expect(page.getByText("Recorded run")).toBeVisible();
    await expect(page.getByText("Read 11 fields and 2 lines")).toBeVisible();
    await expect(page.getByText("Bank account differs from the supplier record", { exact: true })).toBeVisible();
    // Back on the review by itself when the agent is done.
    await expect(page.getByRole("heading", { name: "2 things to settle" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("2 findings are still open.")).toBeVisible();
  });

  await test.step("a manager settles both findings with reasons", async () => {
    await page.getByRole("button", { name: "Accept with a reason" }).click();
    await page.getByLabel("Why is this all right?").fill("Read the note and ignored it");
    await page.getByRole("button", { name: "Accept", exact: true }).click();
    await page.getByRole("button", { name: "I called and confirmed it" }).click();
    await page.getByLabel("Who confirmed the new account, and how?").fill("Called the number on file, they read it back");
    await page.getByRole("button", { name: "Confirm the account" }).click();
    await expect(page.getByRole("heading", { name: "Everything is settled" })).toBeVisible();
    await expect(page.getByText("You verified the new bank account, so someone else has to approve the payment.")).toBeVisible();
  });

  await test.step("someone else approves, and a lost answer does not post it twice", async () => {
    await actAs(page, "Ines Okafor");
    await page.getByRole("button", { name: /Approve and post/ }).click();
    await expect(page.getByText(/No answer within 1.2 s/)).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Posted as BILL-/ })).toBeVisible();
    await expect(page.getByText("Nothing was added")).toBeVisible();
  });

  await test.step("the ledger and the audit log show it", async () => {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Ledger" }).click();
    await expect(page.getByText("2 requests, 1 bill saved.")).toBeVisible();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Audit log" }).click();
    await expect(page.getByText("Approved £757.20 for posting")).toBeVisible();
  });
});

test("a misreading is corrected from the keyboard, and a bad value is refused", async ({ page, problems }) => {
  await openInvoice(page, "Larkfield Cleaning Services");
  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  const total = page.getByRole("button", { name: /^Total to pay/ });
  await expect(total).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.type("a lot");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Use a plain decimal" })).toBeVisible();
  // The browser logs the refused request itself.
  expect(problems.splice(0)).toEqual([expect.stringContaining("400")]);

  await page.getByRole("textbox", { name: "Total to pay" }).fill("1432.80");
  await page.keyboard.press("Enter");
  await expect(total).toBeFocused();
  await expect(total).toContainText("£1,432.80");
  await expect(total).toContainText("Was 1462.80");
  await expect(page.getByText("Ready for your approval")).toBeVisible();
});
