"use client";

import { Button } from "@/features/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto grid max-w-md flex-1 content-center justify-items-start gap-4 px-6 py-20">
      <h1 className="text-2xl">This page could not be loaded</h1>
      <p className="text-soft">Nothing was changed. Try again, and if it keeps happening start over from the link at the bottom of the page.</p>
      {error.digest && <p className="figures text-sm text-faint">Reference {error.digest}</p>}
      <Button look="primary" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
