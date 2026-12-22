import type { Box } from "@/domain/types";
import { PAGE } from "@/samples/invoices";

const MARGIN = { x: 40, y: 22 };

/** The part of the page a value was read from, for screens where the page itself is out of sight. */
export function PageCrop({ src, box }: { src: string; box: Box }) {
  const [left = 0, top = 0, right = 0, bottom = 0] = box;
  const x = Math.max(0, left - MARGIN.x);
  const y = Math.max(0, top - MARGIN.y);
  const width = Math.max(420, Math.min(PAGE.width, right + MARGIN.x) - x);
  const height = bottom + MARGIN.y - y;
  return (
    <span className="relative block overflow-hidden rounded-paper bg-invoice shadow-[0_0_0_1px_var(--line-strong)]" style={{ aspectRatio: `${width} / ${height}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className="absolute max-w-none"
        style={{ width: `${(PAGE.width / width) * 100}%`, left: `${(-x / width) * 100}%`, top: `${(-y / height) * 100}%` }}
      />
    </span>
  );
}
