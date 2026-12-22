import "server-only";
import { MemoryRecords, searchWords, type ApRecords } from "@/agent/records";
import { orderQuantitySchema, type Bill, type Currency, type GoodsReceipt, type PurchaseOrder, type Supplier } from "@/domain/types";
import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "./db";

type SupplierRow = Prisma.SupplierGetPayload<object>;
type OrderRow = Prisma.PurchaseOrderGetPayload<{ include: { lines: true } }>;
type ReceiptRow = Prisma.GoodsReceiptGetPayload<object>;
type BillRow = Prisma.BillGetPayload<object>;

const withLines = { lines: { orderBy: { lineNo: "asc" } } } as const satisfies Prisma.PurchaseOrderInclude;

/** One visitor's records. The workspace is fixed here, so no tool can ask for another one. */
export class WorkspaceRecords implements ApRecords {
  constructor(
    private readonly tx: Db,
    private readonly workspaceId: string,
  ) {}

  async searchSuppliers(text: string) {
    const words = searchWords(text);
    if (words.length === 0) return [];
    const rows = await this.tx.supplier.findMany({
      where: {
        workspaceId: this.workspaceId,
        OR: words.flatMap((word) => [
          { name: { contains: word, mode: "insensitive" as const } },
          { vatNumber: { contains: word, mode: "insensitive" as const } },
        ]),
      },
      orderBy: { id: "asc" },
      take: 10,
    });
    return rows.map(toSupplier);
  }

  async supplier(id: string) {
    const row = await this.tx.supplier.findUnique({ where: { workspaceId_id: { workspaceId: this.workspaceId, id } } });
    return row && toSupplier(row);
  }

  async order(number: string) {
    const row = await this.tx.purchaseOrder.findUnique({
      where: { workspaceId_number: { workspaceId: this.workspaceId, number } },
      include: withLines,
    });
    return row && toOrder(row);
  }

  async ordersFor(supplierId: string) {
    const rows = await this.tx.purchaseOrder.findMany({
      where: { workspaceId: this.workspaceId, supplierId },
      include: withLines,
      orderBy: { number: "asc" },
      take: 20,
    });
    return rows.map(toOrder);
  }

  async receiptsFor(orderNumber: string) {
    const rows = await this.tx.goodsReceipt.findMany({
      where: { workspaceId: this.workspaceId, orderNumber },
      orderBy: { number: "asc" },
    });
    return rows.map(toReceipt);
  }

  async billsFrom(supplierId: string) {
    const rows = await this.tx.bill.findMany({ where: { workspaceId: this.workspaceId, supplierId }, orderBy: { invoiceDate: "asc" } });
    return rows.map(toBill);
  }
}

/** Everything at once, for the inbox: four queries instead of four for every invoice. */
export async function loadAllRecords(tx: Db, workspaceId: string): Promise<MemoryRecords> {
  const where = { workspaceId };
  const [suppliers, orders, receipts, bills] = await Promise.all([
    tx.supplier.findMany({ where }),
    tx.purchaseOrder.findMany({ where, include: withLines }),
    tx.goodsReceipt.findMany({ where }),
    tx.bill.findMany({ where }),
  ]);
  return new MemoryRecords({
    suppliers: suppliers.map(toSupplier),
    orders: orders.map(toOrder),
    receipts: receipts.map(toReceipt),
    bills: bills.map(toBill),
  });
}

function toSupplier({ workspaceId: _, currency, ...row }: SupplierRow): Supplier {
  return { ...row, currency: currency as Currency };
}

function toOrder({ number, supplierId, currency, orderedOn, requester, lines }: OrderRow): PurchaseOrder {
  return {
    number,
    supplierId,
    currency: currency as Currency,
    orderedOn: isoDate(orderedOn),
    requester,
    lines: lines.map(({ lineNo, description, unit, quantity, unitPrice, accountCode }) => ({
      lineNo,
      description,
      unit,
      quantity: quantity.toString(),
      unitPrice: unitPrice.toFixed(Math.max(2, unitPrice.decimalPlaces())),
      accountCode,
    })),
  };
}

function toReceipt({ number, orderNumber, receivedOn, receivedBy, lines }: ReceiptRow): GoodsReceipt {
  return { number, orderNumber, receivedOn: isoDate(receivedOn), receivedBy, lines: orderQuantitySchema.array().parse(lines) };
}

function toBill(row: BillRow): Bill {
  return {
    supplierId: row.supplierId,
    invoiceNumber: row.invoiceNumber,
    invoiceDate: isoDate(row.invoiceDate),
    currency: row.currency as Currency,
    grossMinor: row.grossMinor,
    orderNumber: row.orderNumber,
    orderLines: orderQuantitySchema.array().parse(row.orderLines),
    invoiceId: row.invoiceId,
  };
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
