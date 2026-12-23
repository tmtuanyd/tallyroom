import type { CSSProperties, ReactNode } from "react";
import type { Box } from "@/domain/types";
import { PAGE } from "@/samples/invoices";

/** An invoice page as a sheet of paper. Children are placed over it with `boxStyle`. */
export function PageImage({ src, alt, children, isUrgent = false }: { src: string; alt: string; children?: ReactNode; isUrgent?: boolean }) {
  return (
    <div className="relative aspect-[1240/1754] w-full overflow-hidden rounded-paper bg-invoice shadow-paper">
      {/* A fixed-size WebP that is already small. Resizing it again would only blur the text. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={PAGE.width} height={PAGE.height} fetchPriority={isUrgent ? "high" : "auto"} className="block size-full dark-only:brightness-90" />
      {children}
    </div>
  );
}

/** Pixels on the page to percentages, so the box follows the page at any size. */
export function boxStyle(box: Box, margin: number): CSSProperties {
  const [left = 0, top = 0, right = 0, bottom = 0] = box;
  const x = (value: number) => `${(value / PAGE.width) * 100}%`;
  const y = (value: number) => `${(value / PAGE.height) * 100}%`;
  return { left: x(left - margin), top: y(top - margin), width: x(right - left + 2 * margin), height: y(bottom - top + 2 * margin) };
}
