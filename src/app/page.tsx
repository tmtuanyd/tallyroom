import type { Metadata } from "next";
import { Inbox } from "@/features/inbox/inbox";
import { listInbox } from "@/server/invoices";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage() {
  return <Inbox items={await listInbox(await requireWorkspace())} />;
}
