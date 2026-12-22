import type { ReactNode } from "react";

export function PageHeading({ title, lead, action }: { title: string; lead: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-7">
      <div>
        <h1 className="text-3xl max-sm:text-2xl">{title}</h1>
        <p className="mt-2 max-w-[64ch] text-soft">{lead}</p>
      </div>
      {action}
    </header>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="flex-1 bg-sheet px-4 py-8 lg:px-6 lg:py-10">{children}</div>;
}
