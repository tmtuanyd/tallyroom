"use client";

import { BookOpenCheck, Gauge, History, Inbox, Plug } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PLACES = [
  { href: "/", label: "Inbox", icon: Inbox },
  { href: "/ledger", label: "Ledger", icon: BookOpenCheck },
  { href: "/audit", label: "Audit log", icon: History },
  { href: "/evaluation", label: "Evaluation", icon: Gauge },
  { href: "/connections", label: "Connections", icon: Plug },
] as const;

export function Nav({ className, layout }: { className: string; layout: "bar" | "tabs" }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={className}>
      {PLACES.map(({ href, label, icon: Icon }) => {
        const isHere = href === "/" ? pathname === "/" || pathname.startsWith("/invoices") : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={isHere ? "page" : undefined}
            className={
              layout === "bar"
                ? "flex min-h-10 items-center rounded-control px-3 font-medium text-soft transition-colors hover:bg-sunk hover:text-ink aria-[current]:text-ink aria-[current]:underline aria-[current]:decoration-carbon aria-[current]:decoration-2 aria-[current]:underline-offset-[7px]"
                : "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-faint aria-[current]:text-carbon"
            }
          >
            {layout === "tabs" && <Icon aria-hidden className="size-5" />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
