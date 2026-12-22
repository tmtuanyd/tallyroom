"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { listAudit } from "@/contracts/workspace";
import { call } from "@/features/api";
import { Button } from "@/features/ui/button";
import { EventList } from "@/features/ui/event-list";
import { ErrorNote } from "@/features/ui/notice";

type AuditPage = z.infer<typeof listAudit.output>;

export function AuditLog({ firstPage }: { firstPage: AuditPage }) {
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    // A newer first page is a new list: pages fetched after the old one would leave a gap.
    queryKey: ["audit", firstPage.events[0]?.id],
    queryFn: ({ pageParam, signal }) => call(listAudit, { params: {}, input: pageParam ? { cursor: pageParam } : {}, signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    initialData: { pages: [firstPage], pageParams: [null] },
  });
  return (
    <div className="max-w-3xl">
      <EventList events={data.pages.flatMap(({ events }) => events)} linkInvoices />
      {error && (
        <div className="pt-4">
          <ErrorNote>{error.message}</ErrorNote>
        </div>
      )}
      {hasNextPage && (
        <Button look="secondary" className="mt-5" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Loading…" : "Show older"}
        </Button>
      )}
    </div>
  );
}
