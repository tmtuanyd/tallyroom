import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, it } from "vitest";
import { sampleRecords } from "@/samples/memory";
import { createMcpServer } from "./server";

async function connect() {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(sampleRecords()).connect(serverSide);
  const client = new Client({ name: "test", version: "1" });
  await client.connect(clientSide);
  return client;
}

it("offers the four read-only tools and nothing else", async () => {
  const { tools } = await (await connect()).listTools();
  expect(tools.map(({ name }) => name).toSorted()).toEqual(["check_duplicates", "find_goods_receipts", "find_purchase_orders", "find_supplier"]);
  expect(tools.every(({ annotations }) => annotations?.readOnlyHint)).toBe(true);
});

it("answers a real client, and masks bank accounts", async () => {
  const result = await (await connect()).callTool({ name: "find_supplier", arguments: { query: "Cindergate" } });
  expect(JSON.stringify(result.content)).toContain("SUP-103");
  expect(JSON.stringify(result.content)).not.toContain("30405060");
});

it("explains a wrong call instead of failing", async () => {
  const result = await (await connect()).callTool({ name: "find_purchase_orders", arguments: { orderNumber: null, supplierId: null } });
  expect(result).toMatchObject({ isError: true });
});
