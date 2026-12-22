import type { InboxItem } from "@/contracts/workspace";

const WORDS = { agrees: "agrees", differs: "differs", missing: "not found" } as const;

/** Invoice, order and receipt as three copies of a form. A copy that differs is out of line; a missing one is an outline. */
export function Copies({ documents }: { documents: NonNullable<InboxItem["documents"]> }) {
  const { order, receipt } = documents;
  return (
    <svg viewBox="0 0 54 30" className="h-7.5 w-13.5 shrink-0" role="img" aria-label={`Order ${WORDS[order]}, receipt ${WORDS[receipt]}`}>
      <Sheet x={37} state={receipt} fill="fill-receipt" edge="stroke-receipt-edge" />
      <Sheet x={19} state={order} fill="fill-order" edge="stroke-order-edge" />
      <Sheet x={1} state="agrees" fill="fill-invoice" edge="stroke-invoice-edge" />
    </svg>
  );
}

function Sheet({ x, state, fill, edge }: { x: number; state: keyof typeof WORDS; fill: string; edge: string }) {
  return (
    <rect
      x={x}
      y={state === "differs" ? 9 : 3}
      width={15.5}
      height={20}
      rx={1.5}
      strokeWidth={1.4}
      strokeDasharray={state === "missing" ? "3 2.4" : undefined}
      className={state === "missing" ? "fill-sheet stroke-line-strong" : `${fill} ${edge}`}
    />
  );
}
