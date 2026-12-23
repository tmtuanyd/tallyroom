/**
 * Measures loading and responsiveness of the running production build in Chromium:
 *   npm run build && WORKSPACES_PER_IP_HOUR=1000 npm start, then npm run vitals in a second terminal
 * Nothing is cached. CPU four times slower, 1.6 Mbit/s down, 150 ms round trip: roughly a mid-range phone on slow 4G.
 */
import { chromium, type Page } from "@playwright/test";

const BASE = "http://localhost:4106";
const RUNS = 5;

interface Vitals {
  lcp: number;
  cls: number;
  inp: number;
  scriptKb: number;
}

async function visit(page: Page, open: (page: Page) => Promise<void>, act: (page: Page) => Promise<void>): Promise<Vitals> {
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.setCacheDisabled", { cacheDisabled: true });
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await session.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  await page.addInitScript(`
    window.vitals = { lcp: 0, cls: 0, inp: 0 };
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) vitals.lcp = entry.startTime }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) vitals.cls += entry.value }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (entry.interactionId) vitals.inp = Math.max(vitals.inp, entry.duration) }).observe({ type: "event", durationThreshold: 16, buffered: true });
  `);
  await open(page);
  await page.waitForTimeout(1_000);
  await act(page);
  await page.waitForTimeout(600);
  return page.evaluate<Vitals>(`({ ...vitals, scriptKb: performance.getEntriesByType("resource").filter((r) => r.initiatorType === "script" || r.name.endsWith(".js")).reduce((sum, r) => sum + r.encodedBodySize, 0) / 1024 })`);
}

const browser = await chromium.launch();
const PAGES = [
  { name: "Inbox", path: () => "/", act: async (page: Page) => { for (let i = 0; i < 5; i++) await page.keyboard.press("j"); } },
  { name: "Review", path: (invoice: string) => invoice, act: async (page: Page) => { for (const key of ["2", "3", "4", "1"]) await page.keyboard.press(key, { delay: 60 }); } },
];
for (const { name, path, act } of PAGES) {
  const results: Vitals[] = [];
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    // The first visit creates the demo copy. It is measured on its own below.
    await page.goto(BASE);
    const invoice = (await page.getByRole("main").getByRole("link", { name: "Oakhurst" }).first().getAttribute("href")) ?? "/";
    const fresh = await context.newPage();
    results.push(await visit(fresh, async (target) => void (await target.goto(BASE + path(invoice), { waitUntil: "load" })), act));
    await context.close();
  }
  const median = (key: keyof Vitals) => results.map((result) => result[key]).toSorted((a, b) => a - b)[Math.floor(RUNS / 2)]!;
  console.log(`${name}: LCP ${Math.round(median("lcp"))} ms, CLS ${median("cls").toFixed(3)}, slowest interaction ${median("inp")} ms, scripts ${Math.round(median("scriptKb"))} kB`);
}
const firstVisits: number[] = [];
for (let run = 0; run < RUNS; run++) {
  const context = await browser.newContext();
  const began = performance.now();
  await context.request.get(BASE);
  firstVisits.push(performance.now() - began);
  await context.close();
}
console.log(`First visit, creating the demo copy: ${Math.round(firstVisits.toSorted((a, b) => a - b)[2]!)} ms on the server, no throttling`);
await browser.close();
