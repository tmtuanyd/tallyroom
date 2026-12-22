import type { ComponentProps } from "react";

const LOOKS = {
  primary:
    "bg-carbon text-on-carbon hover:bg-carbon-deep active:translate-y-px disabled:bg-sunk disabled:text-faint disabled:shadow-[inset_0_0_0_1px_var(--line)]",
  secondary:
    "bg-sheet text-ink shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-sunk active:translate-y-px disabled:text-faint disabled:shadow-[inset_0_0_0_1px_var(--line)]",
  danger:
    "bg-sheet text-stop shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-stop-wash hover:shadow-[inset_0_0_0_1px_var(--stop)] active:translate-y-px disabled:text-faint",
  quiet: "text-soft hover:bg-sunk hover:text-ink active:translate-y-px disabled:text-faint",
} as const;

export function buttonClass(look: keyof typeof LOOKS, className = ""): string {
  return `inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold whitespace-nowrap transition-[background-color,box-shadow,color,transform] duration-100 disabled:pointer-events-none ${LOOKS[look]} ${className}`;
}

export function Button({ look, className, type = "button", ...props }: ComponentProps<"button"> & { look: keyof typeof LOOKS }) {
  return <button type={type} className={buttonClass(look, className)} {...props} />;
}

export function Key({ children }: { children: string }) {
  return (
    <kbd className="inline-grid h-5 min-w-5 place-items-center rounded-[5px] border border-line-strong bg-sheet px-1 font-sans text-xs font-medium text-soft max-lg:hidden">
      {children}
    </kbd>
  );
}
