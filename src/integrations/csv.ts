/** Text that a spreadsheet would run as a formula when it opens the file. */
const FORMULA = /^[=+\-@\t\r]/;

type Cell = { text: string } | { amount: string };

/**
 * One CSV row. Text comes from invoices, so it is never allowed to become a
 * formula; amounts are ours and may start with a minus sign.
 */
export function csvRow(cells: Cell[]): string {
  return cells.map((cell) => ("amount" in cell ? cell.amount : quote(FORMULA.test(cell.text) ? `'${cell.text}` : cell.text))).join(",");
}

function quote(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
