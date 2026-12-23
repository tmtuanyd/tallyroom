import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test } from "./support";

test("a real MCP client can look things up with the token from the page, and nothing more", async ({ page, baseURL }) => {
  await page.goto("/connections");
  await page.getByRole("button", { name: "Show the token" }).click();
  const token = await page.getByText(/^tr_mcp_[\w-]+$/).innerText();

  const connect = async (bearer: string) => {
    const client = new Client({ name: "tallyroom-test", version: "1.0.0" });
    const headers = { authorization: `Bearer ${bearer}` };
    await client.connect(new StreamableHTTPClientTransport(new URL("/api/mcp", baseURL), { requestInit: { headers } }));
    return client;
  };
  const client = await connect(token);
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name)).toEqual(["find_supplier", "find_purchase_orders", "find_goods_receipts", "check_duplicates"]);

  const answer = await client.callTool({ name: "find_goods_receipts", arguments: { orderNumber: "PO-7041" } });
  expect(JSON.stringify(answer.content)).toContain("GR-3448");
  await client.close();

  await expect(connect("tr_mcp_wrong")).rejects.toThrow(/token is missing, wrong or expired/);
});
