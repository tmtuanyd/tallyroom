import { test as base, expect, type Page } from "@playwright/test";

/** Fails a test when the page logs an error, throws, or breaks its own content security policy. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
      page.on("pageerror", (error) => problems.push(error.message));
      await use(problems);
      expect(problems, "errors in the browser console").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function openInvoice(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name }).first().click();
  await expect(page.getByRole("tablist", { name: "Invoice" })).toBeVisible();
}

export async function actAs(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: /Acting as/ }).click();
  await page.getByRole("button", { name }).click();
  await expect(page.getByRole("button", { name: `Acting as ${name}` })).toHaveAttribute("aria-expanded", "false");
}
