import { MemoryRecords } from "@/agent/records";
import { BILLS, ORDERS, RECEIPTS, SUPPLIERS } from "./records";

/** The sample company as every visitor first finds it. */
export function sampleRecords(): MemoryRecords {
  return new MemoryRecords({ suppliers: SUPPLIERS, orders: ORDERS, receipts: RECEIPTS, bills: BILLS });
}
