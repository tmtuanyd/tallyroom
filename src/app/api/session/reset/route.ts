import { resetWorkspace as contract } from "@/contracts/workspace";
import { route } from "@/server/route";
import { clientAddress, sessionToken } from "@/server/session";
import { resetWorkspace } from "@/server/workspace";

export const POST = route(contract, async ({ request }) => {
  await resetWorkspace(await sessionToken(), clientAddress(request.headers));
  return { reset: true as const };
});
