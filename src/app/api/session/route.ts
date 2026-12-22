import { updateSession, accountingModeSchema } from "@/contracts/workspace";
import { personIdSchema } from "@/contracts/invoice";
import { findPerson } from "@/domain/people";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db";
import { route } from "@/server/route";

export const PATCH = route(updateSession, async ({ workspace, input }) => {
  const saved = await db().$transaction(async (tx) => {
    const row = await tx.workspace.update({
      where: { id: workspace.id },
      data: { actorId: input.personId, accountingMode: input.accountingMode },
    });
    if (input.personId && input.personId !== workspace.actor.id) {
      await recordAudit(tx, {
        workspaceId: workspace.id,
        invoiceId: null,
        actor: { kind: "system" },
        action: "session.changed",
        summary: `The demo visitor now acts as ${findPerson(input.personId)?.name}`,
        data: { personId: input.personId },
      });
    }
    return row;
  });
  return { personId: personIdSchema.parse(saved.actorId), accountingMode: accountingModeSchema.parse(saved.accountingMode) };
});
