"use client";

import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export function CopyBlock({ label, text, isSecret = false }: { label: string; text: string; isSecret?: boolean }) {
  const [isShown, setIsShown] = useState(!isSecret);
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const button = "grid size-9 shrink-0 place-items-center rounded-control text-soft transition-colors hover:bg-sheet hover:text-ink";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      // Clipboard access can be denied. The text can still be selected by hand.
      setIsShown(true);
      setResult("failed");
    }
    setTimeout(() => setResult(null), 2500);
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium">{label}</p>
      <div className="flex items-start gap-1 rounded-control bg-sunk py-1 pr-1 pl-3.5">
        <code className="min-w-0 flex-1 py-2 text-sm [overflow-wrap:anywhere]">{isShown ? text : text.replace(/tr_mcp_[\w-]+/, "tr_mcp_••••••••••••")}</code>
        {isSecret && (
          <button type="button" onClick={() => setIsShown(!isShown)} aria-label={`${isShown ? "Hide" : "Show"} the ${label.toLowerCase()}`} className={button}>
            {isShown ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
          </button>
        )}
        <button type="button" onClick={() => void copy()} aria-label={`Copy the ${label.toLowerCase()}`} className={button}>
          {result === "copied" ? <Check aria-hidden className="size-4 text-good" /> : <Copy aria-hidden className="size-4" />}
        </button>
      </div>
      <p aria-live="polite" className="text-sm text-soft">
        {result === "copied" && "Copied"}
        {result === "failed" && "Copying is blocked here. Select the text instead."}
      </p>
    </div>
  );
}
