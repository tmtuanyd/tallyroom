import type { Bill, GoodsReceipt, PurchaseOrder, Supplier } from "@/domain/types";

/**
 * The company records the agent may read. Read-only by construction: there is
 * no method here that changes anything.
 */
export interface ApRecords {
  searchSuppliers(text: string): Promise<Supplier[]>;
  supplier(id: string): Promise<Supplier | null>;
  order(number: string): Promise<PurchaseOrder | null>;
  ordersFor(supplierId: string): Promise<PurchaseOrder[]>;
  receiptsFor(orderNumber: string): Promise<GoodsReceipt[]>;
  billsFrom(supplierId: string): Promise<Bill[]>;
}

/** Records held in memory: the samples, for evaluation, recording and seeding. */
export class MemoryRecords implements ApRecords {
  constructor(
    private readonly data: { suppliers: Supplier[]; orders: PurchaseOrder[]; receipts: GoodsReceipt[]; bills: Bill[] },
  ) {}

  async searchSuppliers(text: string) {
    const words = searchWords(text);
    return this.data.suppliers.filter(({ name, vatNumber }) =>
      words.some((word) => `${name} ${vatNumber}`.toLowerCase().includes(word)),
    );
  }

  async supplier(id: string) {
    return this.data.suppliers.find((supplier) => supplier.id === id) ?? null;
  }

  async order(number: string) {
    return this.data.orders.find((order) => order.number === number) ?? null;
  }

  async ordersFor(supplierId: string) {
    return this.data.orders.filter((order) => order.supplierId === supplierId);
  }

  async receiptsFor(orderNumber: string) {
    return this.data.receipts.filter((receipt) => receipt.orderNumber === orderNumber);
  }

  async billsFrom(supplierId: string) {
    return this.data.bills.filter((bill) => bill.supplierId === supplierId);
  }
}

/** Words worth searching for. "GB", "Co." and "Ltd" would match far too much. */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 4)
    .slice(0, 6);
}
