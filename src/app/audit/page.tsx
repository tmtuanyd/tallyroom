import type { Metadata } from "next";
import { AuditLog } from "@/features/audit/audit-log";
import { PageBody, PageHeading } from "@/features/ui/page-heading";
import { listAuditEvents } from "@/server/audit";
import { db } from "@/server/db";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage() {
  const { id } = await requireWorkspace();
  return (
    <PageBody>
      <PageHeading
        title="Audit log"
        lead="Who did what, and why. Each entry is saved together with the change it describes, and the database refuses to alter one afterwards."
      />
      <AuditLog firstPage={await listAuditEvents(db(), id, null)} />
    </PageBody>
  );
}
