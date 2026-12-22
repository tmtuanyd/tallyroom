import { normalizeInvoiceNumber } from "@/domain/duplicates";
import type { Bill, GoodsReceipt, OrderLine, PurchaseOrder, Supplier } from "@/domain/types";

/**
 * Sample company records. Every company, person and account number is made up:
 * the bank codes are all zeros and the phone numbers use Ofcom's drama ranges.
 */

export const BUYER = {
  name: "Fernhollow Hotels Ltd",
  address: ["Accounts payable", "Fernhollow House, 1 Sample Lane", "Exampleton EX1 0AA"],
  vatNumber: "GB 000 1000 00",
} as const;

export const SUPPLIERS: Supplier[] = [
  supplier("SUP-101", "Brackwater Linen Co.", "GB 000 2101 00", "00-00-01 10203040", "020 7946 0101", "accounts@brackwater.example"),
  supplier("SUP-102", "Tolley & Marsh Produce", "GB 000 2102 00", "00-00-02 20304050", "020 7946 0102", "ledger@tolleymarsh.example"),
  supplier("SUP-103", "Cindergate Coffee Roasters", "GB 000 2103 00", "00-00-03 30405060", "020 7946 0103", "billing@cindergate.example"),
  supplier("SUP-104", "Oakhurst Paper & Packaging", "GB 000 2104 00", "00-00-04 40506070", "020 7946 0104", "credit@oakhurstpaper.example"),
  supplier("SUP-105", "Pell Lift Services", "GB 000 2105 00", "00-00-05 50607080", "020 7946 0105", "office@pell-lifts.example"),
  {
    id: "SUP-106",
    name: "Weingut Aldenbach",
    vatNumber: "DE 000000106",
    country: "DE",
    currency: "EUR",
    bankAccount: "DE00 0000 0000 0060 7080 90",
    phone: "+49 30 23125 106",
    email: "rechnung@aldenbach.example",
  },
  supplier("SUP-107", "Harrow Vale Dairy", "GB 000 2107 00", "00-00-07 70809010", "020 7946 0107", "accounts@harrowvale.example"),
  supplier("SUP-108", "Quillfeather Office Supply", "GB 000 2108 00", "00-00-08 80901020", "020 7946 0108", "sales@quillfeather.example"),
  supplier("SUP-109", "Dunmore Refrigeration", "GB 000 2109 00", "00-00-09 90102030", "020 7946 0109", "accounts@dunmore-cold.example"),
  supplier("SUP-110", "Larkfield Cleaning Services", "GB 000 2110 00", "00-00-10 11213141", "020 7946 0110", "invoices@larkfield.example"),
  {
    id: "SUP-111",
    name: "Halcyon Tableware B.V.",
    vatNumber: "NL 000000111B00",
    country: "NL",
    currency: "GBP",
    bankAccount: "NL00 TEST 0000 0011 11",
    phone: "+31 20 555 0111",
    email: "finance@halcyontableware.example",
  },
  supplier("SUP-112", "Stannard Commercial Ovens", "GB 000 2112 00", "00-00-12 12223242", "020 7946 0112", "sales.ledger@stannard-ovens.example"),
];

export const ORDERS: PurchaseOrder[] = [
  order("PO-6980", "SUP-101", "2026-11-10", "Housekeeping", [
    ["Table napkins, white", "each", "200", "1.10", "6110"],
    ["Tablecloths, 90 inch round", "each", "24", "14.25", "6110"],
  ]),
  order("PO-7012", "SUP-101", "2026-11-30", "Housekeeping", [
    ["Duvet cover, king, white cotton", "each", "40", "18.50", "6110"],
    ["Pillowcase, standard, white cotton", "each", "160", "3.20", "6110"],
    ["Bath towel, 500 gsm", "each", "60", "6.75", "6110"],
  ]),
  order("PO-7020", "SUP-102", "2026-12-07", "Kitchen", [
    ["Potatoes, Maris Piper", "kg", "120", "0.68", "5010"],
    ["Carrots, washed", "kg", "45", "0.92", "5010"],
    ["Eggs, free range, tray of 30", "tray", "18", "6.15", "5010"],
    ["Orange juice, fresh, 5 litre", "each", "24", "9.40", "5020"],
  ]),
  order("PO-7033", "SUP-103", "2026-12-04", "Food and beverage", [
    ["House espresso beans", "kg", "60", "14.20", "5020"],
    ["Decaffeinated beans", "kg", "10", "16.40", "5020"],
    ["Delivery", "each", "1", "12.00", "6410"],
  ]),
  order("PO-7041", "SUP-104", "2026-12-01", "Food and beverage", [
    ["Paper carrier bag, medium, box of 250", "box", "24", "31.50", "6130"],
    ["Compostable cup, 8 oz, case of 1,000", "case", "10", "46.00", "6130"],
  ]),
  {
    ...order("PO-7052", "SUP-106", "2026-11-24", "Food and beverage", [
      ["Riesling dry 2024, case of 6", "case", "20", "62.40", "5020"],
      ["Pinot Noir 2023, case of 6", "case", "10", "78.00", "5020"],
      ["Freight", "each", "1", "95.00", "6410"],
    ]),
    currency: "EUR",
  },
  order("PO-7061", "SUP-107", "2026-12-08", "Kitchen", [
    ["Whole milk, 10 litre", "each", "36", "8.85", "5010"],
    ["Butter, unsalted, 40 x 250 g", "case", "4", "71.20", "5010"],
    ["Double cream, 2 litre", "each", "15", "7.96", "5010"],
  ]),
  order("PO-7066", "SUP-108", "2026-12-09", "Front office", [
    ["Copier paper, A4, box of 5 reams", "box", "20", "17.90", "6310"],
    ["Toner cartridge, black", "each", "4", "68.25", "6310"],
  ]),
  order("PO-7070", "SUP-109", "2026-11-26", "Kitchen", [
    ["Undercounter fridge, 150 litre", "each", "2", "642.00", "1410"],
    ["Installation", "each", "1", "140.00", "1410"],
  ]),
  order("PO-7074", "SUP-110", "2026-12-02", "Housekeeping", [
    ["Kitchen deep clean", "visit", "2", "340.00", "6120"],
    ["Window cleaning, all floors", "visit", "1", "210.00", "6120"],
    ["Carpet cleaning, per room", "room", "8", "38.00", "6120"],
  ]),
  order("PO-7081", "SUP-111", "2026-11-19", "Food and beverage", [
    ["Dinner plate, 27 cm", "each", "144", "6.20", "5110"],
    ["Side plate, 17 cm", "each", "144", "4.10", "5110"],
  ]),
  order("PO-7090", "SUP-112", "2026-11-12", "Kitchen", [
    ["Combi oven, 10 tray", "each", "2", "7850.00", "1410"],
    ["Oven stand, stainless", "each", "2", "420.00", "1410"],
    ["Commissioning and staff training", "each", "1", "375.00", "1410"],
  ]),
];

export const RECEIPTS: GoodsReceipt[] = [
  receipt("GR-3391", "PO-6980", "2026-11-20", "R. Castellan"),
  receipt("GR-3452", "PO-7012", "2026-12-10", "R. Castellan"),
  receipt("GR-3467", "PO-7020", "2026-12-11", "J. Moreau"),
  receipt("GR-3470", "PO-7033", "2026-12-11", "J. Moreau"),
  // Six boxes of carrier bags never arrived.
  { ...receipt("GR-3448", "PO-7041", "2026-12-09", "J. Moreau"), lines: [
    { lineNo: 1, quantity: "18" },
    { lineNo: 2, quantity: "10" },
  ] },
  receipt("GR-3459", "PO-7052", "2026-12-10", "J. Moreau"),
  receipt("GR-3474", "PO-7061", "2026-12-14", "J. Moreau"),
  receipt("GR-3477", "PO-7066", "2026-12-15", "D. Whitcombe"),
  receipt("GR-3455", "PO-7070", "2026-12-10", "J. Moreau"),
  receipt("GR-3480", "PO-7074", "2026-12-16", "R. Castellan"),
  receipt("GR-3439", "PO-7081", "2026-12-07", "J. Moreau"),
  // The ovens came in two deliveries.
  { ...receipt("GR-3440", "PO-7090", "2026-12-07", "J. Moreau"), lines: [
    { lineNo: 1, quantity: "1" },
    { lineNo: 2, quantity: "2" },
  ] },
  { ...receipt("GR-3471", "PO-7090", "2026-12-14", "J. Moreau"), lines: [
    { lineNo: 1, quantity: "1" },
    { lineNo: 3, quantity: "1" },
  ] },
];

export const BILLS: (Bill & { externalId: string; postedAt: string })[] = [
  bill("SUP-101", "BL-20398", "2026-11-24", 67_440, "PO-6980", "2026-11-28"),
  bill("SUP-101", "BL-20217", "2026-10-19", 143_280, null, "2026-10-23"),
  bill("SUP-102", "TM/8702", "2026-11-30", 48_615, null, "2026-12-03"),
  bill("SUP-103", "CGR-7590", "2026-11-11", 98_640, null, "2026-11-14"),
  bill("SUP-107", "HVD 54870", "2026-11-16", 71_035, null, "2026-11-19"),
  bill("SUP-109", "DR-4102", "2026-08-17", 26_400, null, "2026-08-21"),
  bill("SUP-110", "LCS-0641", "2026-11-17", 111_600, null, "2026-11-20"),
];

function supplier(id: string, name: string, vatNumber: string, bankAccount: string, phone: string, email: string): Supplier {
  return { id, name, vatNumber, country: "GB", currency: "GBP", bankAccount, phone, email };
}

type LineTuple = [description: string, unit: string, quantity: string, unitPrice: string, accountCode: string];

function order(number: string, supplierId: string, orderedOn: string, requester: string, lines: LineTuple[]): PurchaseOrder {
  return {
    number,
    supplierId,
    currency: "GBP",
    orderedOn,
    requester,
    lines: lines.map(
      ([description, unit, quantity, unitPrice, accountCode], index): OrderLine => ({
        lineNo: index + 1,
        description,
        unit,
        quantity,
        unitPrice,
        accountCode,
      }),
    ),
  };
}

/** A delivery of everything on the order. */
function receipt(number: string, orderNumber: string, receivedOn: string, receivedBy: string): GoodsReceipt {
  const ordered = ORDERS.find((candidate) => candidate.number === orderNumber);
  if (!ordered) throw new Error(`Sample receipt ${number} names an unknown order`);
  return {
    number,
    orderNumber,
    receivedOn,
    receivedBy,
    lines: ordered.lines.map(({ lineNo, quantity }) => ({ lineNo, quantity })),
  };
}

function bill(
  supplierId: string,
  invoiceNumber: string,
  invoiceDate: string,
  grossMinor: number,
  orderNumber: string | null,
  postedOn: string,
) {
  const ordered = ORDERS.find((candidate) => candidate.number === orderNumber);
  return {
    supplierId,
    invoiceNumber,
    invoiceDate,
    currency: "GBP" as const,
    grossMinor,
    orderNumber,
    orderLines: ordered?.lines.map(({ lineNo, quantity }) => ({ lineNo, quantity })) ?? [],
    invoiceId: null,
    externalId: `LEDGER-${normalizeInvoiceNumber(invoiceNumber)}`,
    postedAt: `${postedOn}T10:00:00.000Z`,
  };
}
