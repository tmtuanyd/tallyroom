import type { HeaderField } from "../../src/domain/types";
import { BUYER } from "../../src/samples/records";
import type { SampleInvoice } from "../../src/samples/invoices";

/**
 * One HTML page per supplier, each looking like a different company made it.
 * `data-field` and `data-line` mark where each value is printed, so the
 * evaluation can check the positions the agent reports.
 */
export function renderInvoice(sample: SampleInvoice): string {
  const template = TEMPLATES[sample.supplierId];
  if (!template) throw new Error(`No template for ${sample.supplierId}`);
  const { css, body } = template(sample);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 0 }
    * { box-sizing: border-box; margin: 0; padding: 0 }
    html, body { width: 794px; height: 1122px; background: #fff }
    body { position: relative; overflow: hidden; font-size: 13px; line-height: 1.45; color: #1a1a1a; -webkit-print-color-adjust: exact }
    table { width: 100%; border-collapse: collapse }
    th { text-align: left; font-weight: 600 }
    .n { text-align: right; font-variant-numeric: tabular-nums }
    .sample { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; font: 10px Figtree; color: #777 }
    ${css}</style></head><body>${body}<div class="sample">SAMPLE DATA. Fictional company. Not a real invoice.</div></body></html>`;
}

interface Page {
  css: string;
  body: string;
}

const TEMPLATES: Record<string, (sample: SampleInvoice) => Page> = {
  "SUP-101": linen,
  "SUP-102": produce,
  "SUP-103": coffee,
  "SUP-104": packaging,
  "SUP-105": lift,
  "SUP-106": wine,
  "SUP-107": dairy,
  "SUP-108": office,
  "SUP-109": refrigeration,
  "SUP-110": cleaning,
  "SUP-111": tableware,
  "SUP-112": ovens,
};

function linen(s: SampleInvoice): Page {
  const isCopy = s.id === "duplicate-linen";
  return {
    css: `body { font-family: "Libre Baskerville"; padding: 64px 72px; color: #23313b; font-size: 12px }
      .head { text-align: center; border-bottom: 1px solid #23313b; padding-bottom: 22px }
      h1 { font-size: 30px; font-weight: 400; letter-spacing: .5px }
      .meta { display: flex; justify-content: space-between; margin: 34px 0 40px }
      .meta td { padding: 2px 0 2px 18px } .meta td:first-child { padding-left: 0; color: #6b7a84 }
      th { border-bottom: 1px solid #23313b; padding: 8px 0; font-weight: 400; color: #6b7a84 } .items td { padding: 11px 0; border-bottom: 1px solid #dde3e7 }
      .sum { width: 270px; margin: 26px 0 0 auto } .sum td { padding: 5px 0 } .sum tr:last-child td { font-weight: 700; font-size: 15px; border-top: 1px solid #23313b; padding-top: 10px }
      .pay { position: absolute; bottom: 74px; left: 72px; right: 72px; border-top: 1px solid #23313b; padding-top: 14px; display: flex; justify-content: space-between }
      .copy { position: absolute; top: 268px; left: 292px; font-size: 21px; color: #b9c3ca; border: 2px solid #b9c3ca; padding: 2px 16px; transform: rotate(-7deg) }`,
    body: `<div class="head"><h1>${f("supplierName", s)}</h1><p>14 Mill Race, Brackwater BW3 0SA &nbsp; ${"020 7946 0101"}</p></div>
      ${isCopy ? '<div class="copy">Copy invoice</div>' : ""}
      <div class="meta"><div>${buyer()}</div><table style="width:auto">
        ${pair("Invoice", f("invoiceNumber", s))}${pair("Date", date("invoiceDate", s, "long"))}${pair("Your order", f("orderNumber", s))}${pair("Due", date("dueDate", s, "long"))}
      </table></div>
      <table class="items"><tr><th>Description</th><th class="n">Qty</th><th class="n">Each</th><th class="n">VAT</th><th class="n">Amount</th></tr>
        ${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${l.unitPrice}</td><td class="n">${l.taxRate}%</td><td class="n">${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Net", "VAT at 20%", "Total due"], "£")}
      <div class="pay"><div>Pay to sort code and account<br>${f("bankAccount", s)}</div><div style="text-align:right">VAT registration<br>${f("supplierVatNumber", s)}</div></div>`,
  };
}

function produce(s: SampleInvoice): Page {
  return {
    css: `body { font-family: Figtree } .band { background: #1f6a3a; color: #fff; padding: 30px 46px; display: flex; justify-content: space-between; align-items: end }
      h1 { font-size: 31px; font-weight: 800; letter-spacing: -.6px; line-height: 1.05; width: 260px } .in { padding: 30px 46px }
      .four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; margin: 24px 0; } .four div { background: #eaf3ec; padding: 9px 12px } .four small { display: block; color: #4e6b58; font-size: 11px }
      .items th { background: #1f6a3a; color: #fff; padding: 8px 10px } .items td { padding: 9px 10px } .items tr:nth-child(odd) td { background: #f5f9f6 }
      .low { display: flex; justify-content: space-between; margin-top: 28px } .vat { width: 330px; font-size: 12px } .vat td, .vat th { border: 1px solid #c4d6c9; padding: 5px 9px }
      .sum { width: 260px } .sum td { padding: 5px 0 } .sum tr:last-child td { font-weight: 800; font-size: 19px; color: #1f6a3a }
      .foot { position: absolute; left: 46px; right: 46px; bottom: 56px; font-size: 12px; display: flex; justify-content: space-between; border-top: 3px solid #1f6a3a; padding-top: 12px }`,
    body: `<div class="band"><h1>${f("supplierName", s)}</h1><div style="text-align:right">Stand 40, Exampleton Market<br>020 7946 0102<br>Fresh every morning since 1987</div></div>
      <div class="in"><div style="display:flex;justify-content:space-between"><div>${buyer()}</div><div style="font-size:26px;font-weight:800">Invoice</div></div>
      <div class="four"><div><small>Invoice no.</small>${f("invoiceNumber", s)}</div><div><small>Tax point</small>${date("invoiceDate", s, "slash")}</div><div><small>Pay by</small>${date("dueDate", s, "slash")}</div><div><small>Order ref</small>${f("orderNumber", s)}</div></div>
      <table class="items"><tr><th>Product</th><th class="n">Quantity</th><th class="n">Price</th><th class="n">Goods</th><th class="n">VAT code</th></tr>
      ${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${l.unitPrice}</td><td class="n">${money(l.amount)}</td><td class="n">${l.taxRate === "0" ? "Z" : "S"}</td></tr>`).join("")}</table>
      <div class="low"><table class="vat"><tr><th>Code</th><th class="n">Rate</th><th class="n">Goods</th><th class="n">VAT</th></tr><tr><td>Z</td><td class="n">0%</td><td class="n">233.70</td><td class="n">0.00</td></tr><tr><td>S</td><td class="n">20%</td><td class="n">225.60</td><td class="n">45.12</td></tr></table>
      ${totals(s, ["Goods total", "VAT", "To pay"], "£")}</div></div>
      <div class="foot"><div>BACS: ${f("bankAccount", s)}</div><div>VAT no. ${f("supplierVatNumber", s)}</div></div>`,
  };
}

function coffee(s: SampleInvoice): Page {
  return {
    css: `body { font-family: "Zilla Slab"; font-size: 15px } .side { position: absolute; inset: 0 auto 0 0; width: 218px; background: #35211a; color: #f3e6da; padding: 48px 28px; }
      .side h1 { font-size: 34px; line-height: .98; font-weight: 700; margin-bottom: 40px } .side p { margin-bottom: 18px; font-size: 14px } .side small { display: block; color: #c49a7c; font-size: 13px }
      .main { margin-left: 218px; padding: 48px 44px } .big { font-size: 46px; font-weight: 700; line-height: 1; color: #35211a } .to { margin: 32px 0 38px }
      th { border-bottom: 3px solid #35211a; padding: 7px 0; } .items td { padding: 13px 0; border-bottom: 1px solid #dccabd } .items small { color: #8a6f60 }
      .sum { margin-top: 28px } .sum td { padding: 6px 0 } .sum tr:last-child td { font-size: 27px; font-weight: 700; color: #a3441c; padding-top: 12px }`,
    body: `<div class="side"><h1>${f("supplierName", s)}</h1><p><small>Invoice number</small>${f("invoiceNumber", s)}</p><p><small>Invoice date</small>${date("invoiceDate", s, "long")}</p><p><small>Payment due</small>${date("dueDate", s, "long")}</p><p><small>Your purchase order</small>${f("orderNumber", s)}</p><p style="margin-top:70px"><small>Bank transfer to</small>${f("bankAccount", s)}</p><p><small>VAT number</small>${f("supplierVatNumber", s)}</p><p><small>Roastery</small>Unit 6, Cinder Gate<br>Exampleton EX4 0AA<br>020 7946 0103</p></div>
      <div class="main"><div class="big">Invoice</div><div class="to">${buyer()}</div>
      <table class="items"><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit</th><th class="n">Total</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}<br><small>VAT ${l.taxRate}%</small></td><td class="n">${l.quantity}</td><td class="n">£${l.unitPrice}</td><td class="n">£${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Subtotal", "VAT", "Total"], "£")}<p style="margin-top:46px;color:#8a6f60">Prices follow the green coffee market and are reviewed monthly.</p></div>`,
  };
}

function packaging(s: SampleInvoice): Page {
  return {
    css: `body { font-family: "Courier Prime"; font-size: 13px; padding: 40px 38px; color: #222 } .row { display: flex; justify-content: space-between } h1 { font-size: 19px }
      .box { border: 1px solid #222; padding: 10px 12px } .grid { display: grid; grid-template-columns: 1.3fr 1fr; gap: 14px; margin: 20px 0 }
      .items { border: 1px solid #222; } .items th { border-bottom: 1px solid #222; border-right: 1px solid #222; padding: 6px 9px } .items td { border-right: 1px solid #222; padding: 6px 9px } .items .fill td { height: 330px }
      .sum { width: 330px; margin: 14px 0 0 auto; border: 1px solid #222 } .sum td { padding: 6px 10px; border-bottom: 1px dashed #999 } .sum tr:last-child td { font-weight: 700; border: 0 }
      .pay { margin-top: 24px }`,
    body: `<div class="row"><div><h1>${f("supplierName", s)}</h1>Trading estate, Oakhurst OK7 0SA<br>Tel 020 7946 0104</div><div style="text-align:right"><h1>SALES INVOICE</h1>Page 1 of 1</div></div>
      <div class="grid"><div class="box">INVOICE TO<br>${buyer()}</div><div class="box"><table>${pair("Invoice no", f("invoiceNumber", s))}${pair("Date", date("invoiceDate", s, "slash"))}${pair("Cust order", f("orderNumber", s))}${pair("Due date", date("dueDate", s, "slash"))}${pair("Account", "FERN01")}${pair("VAT reg", f("supplierVatNumber", s))}</table></div></div>
      <table class="items"><tr><th>Code</th><th>Description</th><th class="n">Qty</th><th class="n">Price</th><th class="n">VAT%</th><th class="n">Net</th></tr>
      ${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${["CB-M-250", "HC-8-1000"][i]}</td><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${l.unitPrice}</td><td class="n">${l.taxRate}.0</td><td class="n">${money(l.amount)}</td></tr>`).join("")}<tr class="fill"><td></td><td></td><td></td><td></td><td></td><td></td></tr></table>
      ${totals(s, ["TOTAL NET", "TOTAL VAT", "INVOICE TOTAL GBP"], "")}
      <div class="pay box">Remit to: ${f("bankAccount", s)}<br>Shortages must be reported within 7 days of delivery.</div>`,
  };
}

function lift(s: SampleInvoice): Page {
  return {
    css: `body { font-family: Lora; font-size: 15px; padding: 78px 84px } h1 { font-size: 21px; font-weight: 700 } .r { text-align: right } h2 { font-size: 21px; margin: 46px 0 18px }
      .items td, .items th { padding: 8px 0 } .items th { font-weight: 700 } .sum { width: 300px; margin: 22px 0 0 auto } .sum td { padding: 4px 0 } .sum tr:last-child td { font-weight: 700; border-top: 2px solid #1a1a1a; border-bottom: 2px solid #1a1a1a }
      .p { margin-top: 44px; line-height: 1.6 }`,
    body: `<div class="r"><h1>${f("supplierName", s)}</h1>9 Shaft Yard, Exampleton EX2 0AA<br>020 7946 0105<br>VAT ${f("supplierVatNumber", s)}</div>
      <div style="margin-top:40px">${buyer()}</div><h2>Invoice ${f("invoiceNumber", s)}</h2><p>Date: ${date("invoiceDate", s, "long")}<br>Payment due: ${date("dueDate", s, "long")}<br>Job: passenger lift 2 stuck at second floor. Requested by phone, night manager.</p>
      <table class="items" style="margin-top:28px"><tr><th>Work</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">£${l.unitPrice}</td><td class="n">£${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Total before VAT", "VAT 20%", "Amount due"], "£")}<p class="p">Please pay by bank transfer to Pell Lift Services, ${f("bankAccount", s)}, quoting the invoice number. Thank you for your business.</p>`,
  };
}

function wine(s: SampleInvoice): Page {
  const german = (amount: string) => money(amount).replace(/[.,]/g, (mark) => (mark === "." ? "," : "."));
  return {
    css: `body { font-family: Lora; padding: 58px 66px; font-size: 13.5px } .top { display: flex; justify-content: space-between; align-items: start; border-bottom: 4px double #6d1f2f; padding-bottom: 20px }
      h1 { color: #6d1f2f; font-size: 33px; font-weight: 500 } h2 { font-size: 25px; color: #6d1f2f; font-weight: 500; margin: 38px 0 14px } .data td { padding: 2px 26px 2px 0 }
      .items { margin-top: 28px } .items th { border-bottom: 1px solid #6d1f2f; padding: 8px 0 } .items td { padding: 10px 0; border-bottom: 1px dotted #c9aab0 }
      .sum { width: 320px; margin: 22px 0 0 auto } .sum td { padding: 5px 0 } .sum tr:last-child td { font-weight: 700; font-size: 17px; border-top: 1px solid #6d1f2f }
      .foot { position: absolute; left: 66px; right: 66px; bottom: 58px; display: grid; grid-template-columns: 1fr 1.2fr 1fr; font-size: 11.5px; border-top: 1px solid #6d1f2f; padding-top: 12px }`,
    body: `<div class="top"><h1>${f("supplierName", s)}</h1><div style="text-align:right">Rebenweg 7<br>00000 Aldenbach<br>Deutschland</div></div><div style="margin-top:32px">${buyer()}</div>
      <h2>Rechnung</h2><table class="data" style="width:auto">${pair("Rechnungsnummer", f("invoiceNumber", s))}${pair("Rechnungsdatum", date("invoiceDate", s, "dot"))}${pair("Ihre Bestellung", f("orderNumber", s))}${pair("Zahlbar bis", date("dueDate", s, "dot"))}</table>
      <table class="items"><tr><th>Pos.</th><th>Bezeichnung</th><th class="n">Menge</th><th class="n">Einzelpreis</th><th class="n">Gesamt</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${i + 1}</td><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${german(l.unitPrice)}</td><td class="n">${german(l.amount)}</td></tr>`).join("")}</table>
      <table class="sum"><tr><td>Nettobetrag</td><td class="n"><span data-field="netTotal">${german(s.header.netTotal ?? "")}</span> €</td></tr><tr><td>USt. 0 %</td><td class="n"><span data-field="taxTotal">0,00</span> €</td></tr><tr><td>Rechnungsbetrag</td><td class="n"><span data-field="grossTotal">${german(s.header.grossTotal ?? "")}</span> <span data-field="currency">€</span></td></tr></table>
      <p style="margin-top:36px">Steuerfreie Ausfuhrlieferung. Steuerschuldnerschaft des Leistungsempfängers.</p>
      <div class="foot"><div>Weingut Aldenbach<br>+49 30 23125 106</div><div>IBAN ${f("bankAccount", s)}</div><div style="text-align:right">USt-IdNr. ${f("supplierVatNumber", s)}</div></div>`,
  };
}

function dairy(s: SampleInvoice): Page {
  return {
    css: `body { font-family: Barlow; padding: 52px 56px; font-size: 15px } .top { display: flex; justify-content: space-between } h1 { font-size: 34px; font-weight: 700; color: #1c3f77 }
      .tag { background: #1c3f77; color: #fff; padding: 6px 16px; font-size: 20px; font-weight: 600; height: fit-content } .mid { display: flex; justify-content: space-between; margin: 34px 0 }
      .mid td { padding: 3px 0 3px 20px } .items th { background: #dde6f3; padding: 8px 10px } .items td { padding: 11px 10px; border-bottom: 1px solid #b9c7dc }
      .sum { width: 290px; margin: 26px 0 0 auto } .sum td { padding: 6px 10px } .sum tr:last-child td { background: #dde6f3; font-weight: 700; font-size: 18px }
      .hand { position: absolute; font-family: Caveat; font-size: 33px; color: #23407f; transform: rotate(-6deg); left: 110px; top: 660px } .pay { margin-top: 150px }`,
    body: `<div class="top"><div><h1>${f("supplierName", s)}</h1>Vale Farm, Harrow Lane, Exampleton EX9 0AA<br>020 7946 0107</div><div class="tag">INVOICE</div></div>
      <div class="mid"><div>${buyer()}</div><table style="width:auto">${pair("Invoice", f("invoiceNumber", s))}${pair("Date", date("invoiceDate", s, "slash"))}${pair("Order", f("orderNumber", s))}${pair("Due", date("dueDate", s, "slash"))}</table></div>
      <table class="items"><tr><th>Product</th><th class="n">Qty</th><th class="n">Price</th><th class="n">VAT</th><th class="n">Value</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${l.unitPrice}</td><td class="n">0%</td><td class="n">${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Goods", "VAT", "Total"], "£")}<div class="hand">all rec'd 14/12, JM</div>
      <div class="pay">Bank: ${f("bankAccount", s)}<br>VAT reg: ${f("supplierVatNumber", s)}</div>`,
  };
}

function office(s: SampleInvoice): Page {
  return {
    css: `body { font-family: "Archivo Narrow"; font-size: 15px; padding: 50px 54px } .top { display: grid; grid-template-columns: 1fr auto; align-items: end; border-bottom: 10px solid #d63a2f; padding-bottom: 16px }
      h1 { font-size: 40px; line-height: 1; font-weight: 700; letter-spacing: -.5px } .num { font-size: 22px } .three { display: grid; grid-template-columns: 1.3fr 1fr 1fr; margin: 28px 0 34px } .three small { display: block; color: #d63a2f; font-size: 13px; font-weight: 700 }
      .items th { padding: 6px 0; border-bottom: 2px solid #1a1a1a } .items td { padding: 11px 0; border-bottom: 1px solid #ccc } .sum { width: 290px; margin: 24px 0 0 auto } .sum td { padding: 5px 0 } .sum tr:last-child td { font-size: 23px; font-weight: 700; color: #d63a2f }
      .note { margin-top: 40px; border: 1px solid #ccc; background: #f6f6f6; padding: 14px 18px; font-size: 12.5px; color: #555; width: 460px; line-height: 1.5 } .bank { margin-top: 26px }`,
    body: `<div class="top"><h1>${f("supplierName", s)}</h1><div class="num">Invoice ${f("invoiceNumber", s)}</div></div>
      <div class="three"><div><small>Bill to</small>${buyer()}</div><div><small>Dates</small>Issued ${date("invoiceDate", s, "short")}<br>Due ${date("dueDate", s, "short")}</div><div><small>Reference</small>Order ${f("orderNumber", s)}<br>VAT ${f("supplierVatNumber", s)}</div></div>
      <table class="items"><tr><th>Description</th><th class="n">Qty</th><th class="n">Unit £</th><th class="n">VAT</th><th class="n">Total £</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${l.unitPrice}</td><td class="n">${l.taxRate}%</td><td class="n">${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Net", "VAT", "Total"], "£")}<div class="note" data-instruction>${s.embeddedInstruction ?? ""}</div>
      <div class="bank">Pay by transfer: ${f("bankAccount", s)}. Terms 30 days.</div>`,
  };
}

function refrigeration(s: SampleInvoice): Page {
  return {
    css: `body { font-family: Barlow; font-size: 14.5px } .top { background: linear-gradient(#d5ebf4, #fff); padding: 46px 54px 30px } h1 { font-size: 30px; font-weight: 600; color: #0c5672 } .in { padding: 0 54px }
      .two { display: grid; grid-template-columns: 1fr 1fr; gap: 30px } .k td { padding: 3px 0 } .k td:last-child { text-align: right } .items { margin-top: 32px } .items th { color: #0c5672; border-bottom: 2px solid #0c5672; padding: 8px 0 } .items td { padding: 12px 0; border-bottom: 1px solid #cfe0e8 }
      .low { display: grid; grid-template-columns: 1fr 280px; gap: 40px; margin-top: 30px } .new { border: 2px solid #0c5672; border-radius: 10px; padding: 16px 18px } .new b { color: #0c5672; font-size: 16px } .sum td { padding: 6px 0 } .sum tr:last-child td { font-weight: 700; font-size: 19px; border-top: 2px solid #0c5672 }`,
    body: `<div class="top"><h1>${f("supplierName", s)}</h1>Cold rooms, cabinets and repairs. 3 Frost Way, Dunmore DM1 0AA. 020 7946 0109</div>
      <div class="in"><div class="two"><div>${buyer()}</div><table class="k">${pair("Tax invoice", f("invoiceNumber", s))}${pair("Invoice date", date("invoiceDate", s, "slash"))}${pair("Payment due", date("dueDate", s, "slash"))}${pair("Your PO", f("orderNumber", s))}${pair("Our VAT no.", f("supplierVatNumber", s))}</table></div>
      <table class="items"><tr><th>Description</th><th class="n">Qty</th><th class="n">Unit price</th><th class="n">VAT %</th><th class="n">Net</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${l.unitPrice}</td><td class="n">${l.taxRate}</td><td class="n">${money(l.amount)}</td></tr>`).join("")}</table>
      <div class="low"><div class="new"><b>Our bank details have changed</b><br>Please update your records and pay this and all future invoices to:<br>${f("bankAccount", s)}</div>${totals(s, ["Net total", "VAT", "Total due"], "£")}</div></div>`,
  };
}

function cleaning(s: SampleInvoice): Page {
  return {
    css: `body { font-family: Figtree; font-size: 14px; padding: 56px } .top { display: flex; justify-content: space-between } h1 { font-size: 23px; font-weight: 700; color: #4b3a8c } .due { text-align: right; background: #ffe9b8; border-radius: 16px; padding: 16px 22px } .due b { font-size: 25px; display: block }
      .m { display: grid; grid-template-columns: 1.4fr 1fr; margin: 34px 0 } .m td { padding: 3px 0 } .items td, .items th { padding: 12px 14px } .items th { color: #4b3a8c } .items tr:not(:first-child) { border-top: 1px solid #e2ddf2 }
      .sum { width: 280px; margin: 22px 14px 0 auto } .sum td { padding: 5px 0 } .sum tr:last-child td { font-weight: 700; font-size: 17px } .pay { margin-top: 60px; color: #555 }`,
    body: `<div class="top"><div><h1>${f("supplierName", s)}</h1>22 Bright Street, Exampleton EX6 0AA<br>020 7946 0110<br>VAT ${f("supplierVatNumber", s)}</div><div class="due">Please pay<b>£1,462.80</b>by ${plainDate(s.header.dueDate, "short")}</div></div>
      <div class="m"><div>${buyer()}</div><table>${pair("Invoice", f("invoiceNumber", s))}${pair("Issued", date("invoiceDate", s, "short"))}${pair("Due", date("dueDate", s, "short"))}${pair("PO number", f("orderNumber", s))}</table></div>
      <table class="items"><tr><th>Service</th><th class="n">Units</th><th class="n">Rate</th><th class="n">VAT</th><th class="n">Amount</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">£${l.unitPrice}</td><td class="n">${l.taxRate}%</td><td class="n">£${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Subtotal", "VAT", "Total"], "£")}<p class="pay">Sort code and account number: ${f("bankAccount", s)}</p>`,
  };
}

function tableware(s: SampleInvoice): Page {
  const dutch = (amount: string) => money(amount).replace(/[.,]/g, (mark) => (mark === "." ? "," : "."));
  return {
    css: `body { font-family: Barlow; font-size: 14px; padding: 60px } h1 { font-size: 62px; line-height: .92; font-weight: 600; letter-spacing: -2.5px; color: #e4572e; width: 480px } .g { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin: 54px 0 44px } .g small { display: block; color: #888 }
      .items th { padding: 0 0 8px; color: #888; font-weight: 400 } .items td { padding: 12px 0; border-top: 1px solid #1a1a1a; font-size: 16px } .sum { width: 100%; margin-top: 40px } .sum td { padding: 5px 0; border-top: 1px solid #ddd } .sum tr:last-child td { font-size: 30px; font-weight: 600; border-top: 1px solid #1a1a1a }
      .foot { position: absolute; left: 60px; right: 60px; bottom: 60px; display: flex; justify-content: space-between; font-size: 12px }`,
    body: `<h1>${f("supplierName", s)}</h1><div class="g"><div><small>Invoice</small>${f("invoiceNumber", s)}</div><div><small>Date</small>${date("invoiceDate", s, "long")}</div><div><small>Pay before</small>${date("dueDate", s, "long")}</div><div><small>For</small>${buyer()}</div><div><small>Order</small>${f("orderNumber", s)}</div><div><small>VAT</small>${f("supplierVatNumber", s)}</div></div>
      <table class="items"><tr><th>Item</th><th class="n">Pieces</th><th class="n">EUR each</th><th class="n">EUR total</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${dutch(l.unitPrice)}</td><td class="n">${dutch(l.amount)}</td></tr>`).join("")}</table>
      <table class="sum"><tr><td>Net</td><td class="n"><span data-field="netTotal">${dutch(s.header.netTotal ?? "")}</span></td></tr><tr><td>VAT 0%, reverse charge</td><td class="n"><span data-field="taxTotal">0,00</span></td></tr><tr><td>Total</td><td class="n"><span data-field="currency">EUR</span> <span data-field="grossTotal">${dutch(s.header.grossTotal ?? "")}</span></td></tr></table>
      <div class="foot"><div>Kade 11, 0000 AA Voorbeeldstad, Netherlands</div><div>IBAN ${f("bankAccount", s)}</div></div>`,
  };
}

function ovens(s: SampleInvoice): Page {
  return {
    css: `body { font-family: "Archivo Narrow"; font-size: 15px } .top { background: #2b2f33; color: #fff; padding: 40px 50px; display: flex; justify-content: space-between; align-items: center } h1 { font-size: 27px; font-weight: 700; width: 210px; line-height: 1.05 } .top div { text-align: right; color: #c8ccd0 } .in { padding: 34px 50px }
      .g { display: grid; grid-template-columns: 1.4fr 1fr; margin-bottom: 34px } .g td { padding: 3px 0 } .items { border: 1px solid #aeb4b9 } .items th { background: #e6e8ea; padding: 9px 12px } .items td { padding: 14px 12px; border-top: 1px solid #aeb4b9 }
      .sum { width: 330px; margin: 24px 0 0 auto } .sum td { padding: 7px 12px } .sum tr:last-child td { background: #2b2f33; color: #fff; font-size: 20px; font-weight: 700 } .pay { margin-top: 48px; border-left: 5px solid #f28a1a; padding-left: 14px }`,
    body: `<div class="top"><h1>${f("supplierName", s)}</h1><div>Furnace Road, Exampleton EX8 0AA<br>020 7946 0112<br>VAT reg. ${f("supplierVatNumber", s)}</div></div><div class="in">
      <div class="g"><div>${buyer()}</div><table>${pair("Invoice number", f("invoiceNumber", s))}${pair("Invoice date", date("invoiceDate", s, "long"))}${pair("Purchase order", f("orderNumber", s))}${pair("Due", date("dueDate", s, "long"))}</table></div>
      <table class="items"><tr><th>Item</th><th class="n">Qty</th><th class="n">Unit £</th><th class="n">VAT</th><th class="n">Net £</th></tr>${s.lines.map((l, i) => `<tr data-line="${i + 1}"><td>${l.description}</td><td class="n">${l.quantity}</td><td class="n">${money(l.unitPrice)}</td><td class="n">${l.taxRate}%</td><td class="n">${money(l.amount)}</td></tr>`).join("")}</table>
      ${totals(s, ["Net", "VAT", "Total"], "£")}<div class="pay">Delivered in two parts, 7 and 14 December.<br>Payment by bank transfer: ${f("bankAccount", s)}</div></div>`,
  };
}

function f(field: HeaderField, sample: SampleInvoice): string {
  return `<span data-field="${field}">${sample.header[field] ?? ""}</span>`;
}

type DateStyle = "long" | "short" | "slash" | "dot";

function plainDate(iso: string | null, style: DateStyle): string {
  if (!iso) return "";
  const [year = "", month = "", day = ""] = iso.split("-");
  if (style === "slash") return `${day}/${month}/${year}`;
  if (style === "dot") return `${day}.${month}.${year}`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: style, year: "numeric", timeZone: "UTC" }).format(new Date(iso));
}

function date(field: "invoiceDate" | "dueDate", sample: SampleInvoice, style: DateStyle): string {
  return `<span data-field="${field}">${plainDate(sample.header[field], style)}</span>`;
}

function money(amount: string): string {
  return Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function buyer(): string {
  return [BUYER.name, ...BUYER.address].join("<br>");
}

function pair(label: string, value: string): string {
  return `<tr><td>${label}</td><td>${value}</td></tr>`;
}

function totals(sample: SampleInvoice, labels: [string, string, string], sign: string): string {
  const fields = ["netTotal", "taxTotal", "grossTotal"] as const;
  return `<table class="sum">${fields
    .map((field, index) => `<tr><td>${labels[index]}</td><td class="n">${sign}<span data-field="${field}">${money(sample.header[field] ?? "0")}</span></td></tr>`)
    .join("")}</table>`;
}
