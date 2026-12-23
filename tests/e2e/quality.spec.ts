import AxeBuilder from "@axe-core/playwright";
import { expect, openInvoice, test } from "./support";

const PAGES = ["/", "/ledger", "/audit", "/evaluation", "/connections"];
const VIEWS = ["review", "fields", "steps", "history"];

for (const colorScheme of ["light", "dark"] as const) {
  test(`no accessibility violations in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const scan = async (where: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const found = violations.flatMap(({ id, nodes }) => nodes.map(({ target }) => `${where}: ${id} ${target.join(" ")}`));
      expect(found).toEqual([]);
    };
    for (const path of PAGES) {
      await page.goto(path);
      await scan(path);
    }
    await openInvoice(page, "Oakhurst Paper & Packaging");
    for (const view of VIEWS) {
      await page.goto(`${new URL(page.url()).pathname}?view=${view}`);
      await expect(page.getByRole("tab", { selected: true })).toHaveId(`tab-${view}`);
      await scan(view);
    }
  });
}

test("nothing overflows sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const path of PAGES) {
    await page.goto(path);
    expect(await overflow(), path).toBe(0);
  }
  await openInvoice(page, "Oakhurst Paper & Packaging");
  for (const view of VIEWS) {
    await page.goto(`${new URL(page.url()).pathname}?view=${view}`);
    expect(await overflow(), view).toBe(0);
  }
});
