"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { updateSession } from "@/contracts/workspace";
import { formatMoney } from "@/domain/format";
import { PEOPLE, type PersonId } from "@/domain/people";
import { approvalLimitMinor, ROLE_NAMES } from "@/domain/policy";
import { call } from "@/features/api";

/** The demo lets you act as each of three people, to see what each may do. */
export function PersonMenu({ personId }: { personId: PersonId }) {
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const queries = useQueryClient();
  const change = useMutation({
    mutationFn: (next: PersonId) => call(updateSession, { params: {}, input: { personId: next } }),
    onSuccess: async () => {
      setIsOpen(false);
      // What a person may do is decided on the server, so ask again.
      await queries.invalidateQueries();
      router.refresh();
    },
  });
  const shownId = change.isPending ? change.variables : personId;
  const shown = PEOPLE.find(({ id }) => id === shownId) ?? PEOPLE[0];

  useEffect(() => {
    if (!isOpen) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !container.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [isOpen]);

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="person-list"
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-10 items-center gap-2.5 rounded-control px-2.5 text-left transition-colors hover:bg-sunk"
      >
        <span className="sr-only">Acting as</span>
        <Initials name={shown.name} />
        <span className="max-sm:sr-only">
          <span className="block text-sm font-semibold">{shown.name}</span>
          <span className="block text-xs text-faint">{ROLE_NAMES[shown.role]}</span>
        </span>
        <ChevronDown aria-hidden className={`size-4 text-faint transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && (
        <div id="person-list" className="absolute top-full right-0 z-40 mt-2 w-80 max-w-[calc(100vw-1.5rem)] animate-arrive rounded-panel bg-sheet p-2 shadow-float">
          <p className="px-3 pt-2 pb-3 text-sm text-soft">Act as another person to see their limit. The server checks every action against it.</p>
          {PEOPLE.map(({ id, name, role }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === shownId}
              disabled={change.isPending}
              onClick={() => change.mutate(id)}
              className="flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left transition-colors hover:bg-sunk aria-pressed:bg-carbon-wash"
            >
              <Initials name={name} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{name}</span>
                <span className="block text-sm text-soft">
                  {ROLE_NAMES[role]}, {limitText(role)}
                </span>
              </span>
              {id === shownId && <Check aria-hidden className="size-4.5 text-carbon" />}
            </button>
          ))}
          {change.isError && <p className="px-3 py-2 text-sm text-stop">{change.error.message}</p>}
        </div>
      )}
    </div>
  );
}

function limitText(role: (typeof PEOPLE)[number]["role"]): string {
  const limit = approvalLimitMinor(role);
  return Number.isFinite(limit) ? `up to ${formatMoney(limit, "GBP").replace(".00", "")}` : "no limit";
}

function Initials({ name }: { name: string }) {
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-sheet">
      {name
        .split(" ")
        .map(([first]) => first)
        .join("")}
    </span>
  );
}
