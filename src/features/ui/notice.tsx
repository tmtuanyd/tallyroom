import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** A failure, said where it happened. */
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex animate-arrive items-start gap-2 text-base text-stop">
      <CircleAlert aria-hidden className="mt-0.5 size-4.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
