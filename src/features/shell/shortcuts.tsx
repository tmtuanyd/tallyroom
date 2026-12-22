"use client";

import { Keyboard, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Key } from "@/features/ui/button";

const STORAGE_KEY = "tallyroom:shortcuts";
const CHANGED = "tallyroom:shortcuts-changed";

const isEnabled = () => localStorage.getItem(STORAGE_KEY) !== "off";
function subscribe(notify: () => void) {
  window.addEventListener(CHANGED, notify);
  return () => window.removeEventListener(CHANGED, notify);
}

/**
 * Single-key shortcuts. They stay out of the way while someone types, inside
 * dialogs and with modifier keys, and can be switched off (WCAG 2.1.4).
 */
export function useShortcuts(shortcuts: Record<string, () => void>) {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || !isEnabled()) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable], dialog")) return;
      const run = latest.current[event.key];
      if (!run) return;
      event.preventDefault();
      run();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

const LIST: { keys: string[]; does: string }[] = [
  { keys: ["J", "K"], does: "Next and previous invoice, finding or field" },
  { keys: ["Enter"], does: "Open the selected invoice, or act on the selected finding" },
  { keys: ["["], does: "Previous invoice" },
  { keys: ["]"], does: "Next invoice" },
  { keys: ["1", "2", "3", "4"], does: "Review, fields, agent steps, history" },
  { keys: ["R"], does: "Let the agent read the invoice" },
  { keys: ["A"], does: "Go to approve and post" },
  { keys: ["U"], does: "Back to the inbox" },
  { keys: ["?"], does: "Show this list" },
];

export function ShortcutsDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const enabled = useSyncExternalStore(subscribe, isEnabled, () => true);
  const open = () => dialog.current?.showModal();
  useShortcuts({ "?": open });

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label="Keyboard shortcuts"
        className="grid size-10 place-items-center rounded-control text-soft transition-colors hover:bg-sunk hover:text-ink max-lg:hidden"
      >
        <Keyboard aria-hidden className="size-5" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="shortcuts-title"
        onClick={(event) => event.target === dialog.current && dialog.current.close()}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-panel bg-sheet p-0 text-ink shadow-float backdrop:bg-desk-deep/70 open:animate-arrive"
      >
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="shortcuts-title" className="text-xl">
              Review from the keyboard
            </h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="grid size-10 place-items-center rounded-control text-soft hover:bg-sunk hover:text-ink">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <dl className="divide-y divide-line">
            {LIST.map(({ keys, does }) => (
              <div key={does} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-soft">{does}</dt>
                <dd className="flex gap-1">
                  {keys.map((key) => (
                    <Key key={key}>{key}</Key>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <label className="mt-4 flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => {
                localStorage.setItem(STORAGE_KEY, event.target.checked ? "on" : "off");
                window.dispatchEvent(new Event(CHANGED));
              }}
              className="size-4.5 accent-carbon"
            />
            Use single-key shortcuts
          </label>
        </div>
      </dialog>
    </>
  );
}
