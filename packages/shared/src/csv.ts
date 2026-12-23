type CsvCell = string | { decimal: string } | null;

// Text is always quoted and spreadsheet formulas in user-provided fields are neutralized.
function escapeCell(cell: CsvCell) {
  if (cell === null) return "";
  if (typeof cell !== "string") {
    if (!/^-?\d+(?:\.\d+)?$/.test(cell.decimal)) throw new Error("Invalid CSV decimal");
    return cell.decimal;
  }
  const safe = /^[\s\u0000-\u001f\u007f\ufeff]*[=+\-@]/u.test(cell) || /^[\t\r\n]/.test(cell) ? "'" + cell : cell;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function csvResponse(filename: string, columns: string[], rows: CsvCell[][]) {
  if (!/^[a-zA-Z0-9_-]+\.csv$/.test(filename)) throw new Error("Invalid CSV filename");
  if (rows.some(row => row.length !== columns.length)) throw new Error("CSV row width mismatch");
  const content = "\ufeff" + [columns, ...rows].map(row => row.map(escapeCell).join(",")).join("\r\n") + "\r\n";
  return new Response(content, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}

export const csvDecimal = (decimal: string | null) => decimal === null ? null : { decimal };
