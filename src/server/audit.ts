import "server-only";
import type { AuditEvent } from "@/contracts/invoice";
import { findPerson } from "@/domain/people";
import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "./db";

export type AuditAction =
  | "workspace.created"
  | "run.finished"
  | "run.failed"
  | "run.refused"
  | "field.corrected"
  | "finding.accepted"
  | "bank.verified"
  | "invoice.rejected"
  | "message.approved"
  | "posting.approved"
  | "posting.retried"
  | "posting.completed"
  | "posting.failed"
  | "posting.returned"
  | "session.changed";

export interface AuditEntry {
  workspaceId: string;
  invoiceId: string | null;
  actor: { kind: "person"; id: string } | { kind: "agent" } | { kind: "system" };
  action: AuditAction;
  summary: string;
  data: Prisma.InputJsonObject;
}

/** Always called with the transaction that makes the change, so neither can exist without the other. */
export async function recordAudit(tx: Db, { actor, ...entry }: AuditEntry): Promise<void> {
  await tx.auditEvent.create({
    data: { ...entry, actorKind: actor.kind, actorId: actor.kind === "person" ? actor.id : actor.kind },
  });
}

const ACTOR_NAMES: Record<string, string> = { agent: "Agent", system: "Tallyroom" };

export function toAuditEvent(row: {
  id: bigint;
  invoiceId: string | null;
  actorKind: string;
  actorId: string;
  action: string;
  summary: string;
  at: Date;
}): AuditEvent {
  return {
    id: String(row.id),
    invoiceId: row.invoiceId,
    actorKind: row.actorKind as AuditEvent["actorKind"],
    actorName: ACTOR_NAMES[row.actorId] ?? findPerson(row.actorId)?.name ?? row.actorId,
    action: row.action,
    summary: row.summary,
    at: row.at.toISOString(),
  };
}

const PAGE_SIZE = 40;

/** Pages by id, so events added meanwhile neither shift nor repeat a row. */
export async function listAuditEvents(tx: Db, workspaceId: string, cursor: string | null) {
  const rows = await tx.auditEvent.findMany({
    where: { workspaceId, ...(cursor ? { id: { lt: BigInt(cursor) } } : {}) },
    orderBy: { id: "desc" },
    take: PAGE_SIZE + 1,
  });
  const events = rows.slice(0, PAGE_SIZE).map(toAuditEvent);
  return { events, nextCursor: rows.length > PAGE_SIZE ? (events.at(-1)?.id ?? null) : null };
}
