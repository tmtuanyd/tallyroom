/** Draws the sample invoices: a real PDF (or a scan), the page image the agent reads, and where each value is printed. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createCanvas } from "@napi-rs/canvas";
import { chromium } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import sharp from "sharp";
import type { Box, HeaderField } from "../../src/domain/types";
import { PAGE, SAMPLE_INVOICES } from "../../src/samples/invoices";
import { renderInvoice } from "./templates";

const OUT = "public/samples";
const CSS_WIDTH = 794;
const SCALE = PAGE.width / CSS_WIDTH;
/** A slightly crooked scan, in degrees. */
const TILT = 1.4;

const FONTS: [family: string, slug: string, weights: number[]][] = [
  ["Libre Baskerville", "libre-baskerville", [400, 700]],
  ["Figtree", "figtree", [400, 600, 700, 800]],
  ["Zilla Slab", "zilla-slab", [400, 600, 700]],
  ["Courier Prime", "courier-prime", [400, 700]],
  ["Lora", "lora", [400, 500, 700]],
  ["Archivo Narrow", "archivo-narrow", [400, 600, 700]],
  ["Barlow", "barlow", [400, 600, 700]],
  ["Caveat", "caveat", [500]],
];

export interface PrintedPositions {
  fields: Partial<Record<HeaderField, Box>>;
  lines: Box[];
  instruction: Box | null;
}

const fontCss = (
  await Promise.all(
    FONTS.flatMap(([family, slug, weights]) =>
      weights.map(async (weight) => {
        const file = await readFile(`node_modules/@fontsource/${slug}/files/${slug}-latin-${weight}-normal.woff2`);
        return `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url(data:font/woff2;base64,${file.toString("base64")}) }`;
      }),
    ),
  )
).join("\n");

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: CSS_WIDTH, height: 1123 } });
const positions: Record<string, PrintedPositions> = {};

for (const sample of SAMPLE_INVOICES) {
  await page.setContent(renderInvoice(sample).replace("<style>", `<style>${fontCss}`));
  await page.evaluate(() => document.fonts.ready);
  const printed = await printedBoxes("[data-field], [data-line], [data-instruction]");
  const pdf = await page.pdf({ width: "210mm", height: "297mm", printBackground: true, pageRanges: "1" });
  let image = await rasterise(pdf);
  let place = (box: number[]): Box => box.map((value) => Math.round(value * SCALE));

  if (sample.file === "jpg") {
    image = await degrade(image);
    const straight = place;
    place = (box) => rotate(straight(box), TILT);
    await writeFile(`${OUT}/${sample.id}.jpg`, await sharp(image).jpeg({ quality: 58 }).toBuffer());
  } else {
    await writeFile(`${OUT}/${sample.id}.pdf`, pdf);
  }
  await sharp(image).webp({ quality: 86 }).toFile(`${OUT}/${sample.id}.page.webp`);
  await sharp(image).resize({ width: 160 }).webp({ quality: 78 }).toFile(`${OUT}/${sample.id}.thumb.webp`);

  positions[sample.id] = {
    fields: Object.fromEntries(printed.flatMap(({ field, box }) => (field ? [[field, place(box)]] : []))),
    lines: printed.flatMap(({ line, box }) => (line ? [place(box)] : [])),
    instruction: printed.flatMap(({ isInstruction, box }) => (isInstruction ? [place(box)] : []))[0] ?? null,
  };
  console.log(sample.id);
}
await browser.close();
await writeFile("src/evals/printed-positions.json", `${JSON.stringify(positions, null, 1)}\n`);

/** In CSS pixels, in document order. */
function printedBoxes(selector: string) {
  return page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return {
        field: element.getAttribute("data-field"),
        line: element.getAttribute("data-line"),
        isInstruction: element.hasAttribute("data-instruction"),
        box: [left, top, right, bottom],
      };
    }),
  );
}

/** Rasterised from the PDF itself, so the agent reads exactly what the supplier "sent". */
async function rasterise(pdf: Uint8Array): Promise<Buffer> {
  const document = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
  const first = await document.getPage(1);
  const viewport = first.getViewport({ scale: PAGE.width / first.getViewport({ scale: 1 }).width });
  const canvas = createCanvas(PAGE.width, PAGE.height);
  // pdf.js is typed for the browser's canvas; the Node canvas has the same drawing API.
  await first.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
  return canvas.toBuffer("image/png");
}

async function degrade(image: Buffer): Promise<Buffer> {
  const { width, height } = PAGE;
  const noise = await sharp({ create: { width, height, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 26 } } }).png().toBuffer();
  const shade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="0.25"><stop offset="0" stop-color="#777" stop-opacity=".62"/><stop offset=".16" stop-color="#aaa" stop-opacity=".2"/><stop offset="1" stop-color="#ddd" stop-opacity=".12"/></linearGradient><radialGradient id="s"><stop offset=".78" stop-color="#8a5a2b" stop-opacity="0"/><stop offset=".9" stop-color="#8a5a2b" stop-opacity=".42"/><stop offset="1" stop-color="#8a5a2b" stop-opacity="0"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="905" cy="1180" r="150" fill="url(#s)"/><rect x="0" y="742" width="${width}" height="3" fill="#666" opacity=".4"/></svg>`,
  );
  const tilted = await sharp(image).rotate(TILT, { background: "#d6d4cd" }).toBuffer({ resolveWithObject: true });
  const cropped = await sharp(tilted.data)
    .extract({ left: Math.round((tilted.info.width - width) / 2), top: Math.round((tilted.info.height - height) / 2), width, height })
    .toBuffer();
  return sharp(await sharp(cropped).resize({ width: 580 }).toBuffer())
    .resize({ width, height, fit: "fill" })
    .greyscale()
    .linear(0.66, 62)
    .composite([
      { input: noise, blend: "soft-light" },
      { input: shade, blend: "multiply" },
    ])
    .png()
    .toBuffer();
}

/** Where an upright box ends up when the page is turned about its centre. */
function rotate(box: Box, degrees: number): Box {
  const [left = 0, top = 0, right = 0, bottom = 0] = box;
  const angle = (degrees * Math.PI) / 180;
  const centre = { x: PAGE.width / 2, y: PAGE.height / 2 };
  const corners = [[left, top], [right, top], [left, bottom], [right, bottom]].map(([x = 0, y = 0]) => ({
    x: centre.x + (x - centre.x) * Math.cos(angle) - (y - centre.y) * Math.sin(angle),
    y: centre.y + (x - centre.x) * Math.sin(angle) + (y - centre.y) * Math.cos(angle),
  }));
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round);
}
