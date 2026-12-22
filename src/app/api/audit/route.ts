import { listAudit } from "@/contracts/workspace";
import { listAuditEvents } from "@/server/audit";
import { db } from "@/server/db";
import { route } from "@/server/route";

export const GET = route(listAudit, ({ workspace, input }) => listAuditEvents(db(), workspace.id, input.cursor ?? null));
