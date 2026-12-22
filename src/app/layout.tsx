import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { personIdSchema } from "@/contracts/invoice";
import { Nav } from "@/features/shell/nav";
import { PersonMenu } from "@/features/shell/person-menu";
import { Providers } from "@/features/shell/providers";
import { ResetButton } from "@/features/shell/reset-button";
import { ShortcutsDialog } from "@/features/shell/shortcuts";
import { ThemeToggle } from "@/features/shell/theme";
import { THEME_SCRIPT } from "@/features/shell/theme-script";
import { AppError } from "@/server/errors";
import { requireWorkspace } from "@/server/session";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tallyroom", template: "%s | Tallyroom" },
  description: "An agent reads supplier invoices, checks them against orders and deliveries, and prepares the entry. A person approves it.",
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#141b21" },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh">
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <Providers>{await renderShell(children)}</Providers>
      </body>
    </html>
  );
}

async function renderShell(children: ReactNode) {
  try {
    const { actor } = await requireWorkspace();
    return (
      <div className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-50 rounded-control bg-carbon px-4 py-2 text-on-carbon focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-line bg-sheet">
          <div className="flex h-14 items-center gap-2 px-3 lg:px-6">
            <Link href="/" className="mr-5 flex items-center gap-2.5 rounded-control text-lg font-bold tracking-tight">
              <Mark />
              Tallyroom
            </Link>
            <Nav layout="bar" className="flex gap-1 max-lg:hidden" />
            <div className="ml-auto flex items-center gap-1">
              <ShortcutsDialog />
              <ThemeToggle />
              <PersonMenu personId={personIdSchema.parse(actor.id)} />
            </div>
          </div>
        </header>
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
        <footer className="border-t border-line bg-sheet px-4 py-3 text-sm text-soft max-lg:pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:px-6">
          Sample data from fictional companies. Your copy is private, no payment or email leaves it, and it is deleted after 24 hours. <ResetButton />
        </footer>
        <Nav layout="tabs" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-sheet pb-[env(safe-area-inset-bottom)] lg:hidden" />
      </div>
    );
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 px-6">
        <h1 className="text-2xl">Tallyroom cannot open a new demo</h1>
        <p className="text-soft">{error.message}</p>
      </main>
    );
  }
}

/** Three copies of one form. The last is shorter: something was not received. */
function Mark() {
  return (
    <svg aria-hidden viewBox="0 0 22 20" className="h-5 w-5.5">
      <path d="M0 0h22v5.5H0z" className="fill-carbon" />
      <path d="M0 7.25h22v5.5H0z" className="fill-order-edge" />
      <path d="M0 14.5h14V20H0z" className="fill-receipt-edge" />
    </svg>
  );
}
