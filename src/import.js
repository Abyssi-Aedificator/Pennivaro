export const banks = {
  rbc: {
    name: "Royal Bank of Canada (RBC)",
    columns: ["type de compte", "date de l'operation", "description 1", "cad"],
    dateOrder: "mdy"
  }
};

function normalizeHeader(value) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’]/g, "'").toLowerCase();
}

export function decodeCSV(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

export function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (quoted || !field) quoted = !quoted;
      else field += ch;
    } else if (!quoted && ch === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && (ch === "\r" || ch === "\n")) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
  row.push(field);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

export function parseDate(value, order) {
  const m = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m && !iso) return null;
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] :
    order === "mdy" ? [m[3], m[1], m[2]] : [m[3], m[2], m[1]];
  const date = year + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0");
  const d = new Date(date + "T00:00:00Z");
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === date ? date : null;
}

export function parseAmount(value) {
  const trimmed = value.trim();
  if (!/^[-+]?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const cents = Math.round(Number(trimmed) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function parseStatement(text, bankId) {
  const bank = banks[bankId];
  if (!bank) throw new Error("Choose a supported bank in Settings.");
  const rows = parseCSV(text);
  if (!rows.length) throw new Error("The statement is empty.");
  const headings = rows[0].map(normalizeHeader);
  const indices = bank.columns.map(column => headings.indexOf(column));
  if (indices.includes(-1)) throw new Error("Missing RBC columns: " + bank.columns.filter((_, i) => indices[i] < 0).join(", "));
  const records = [], errors = [];
  rows.slice(1).forEach((row, index) => {
    const [account, rawDate, name, amount] = indices.map(i => (row[i] ?? "").trim());
    const date = parseDate(rawDate, bank.dateOrder);
    const cents = parseAmount(amount);
    if (!account || !date || !name || cents === null) {
      errors.push(index + 2);
      return;
    }
    records.push({ bank: bankId, account, date, name, cents });
  });
  return { records, errors };
}

export function transactionKey(t) {
  return JSON.stringify([t.bank, t.sourceAccount ?? t.account, t.date, t.sourceName ?? t.name, t.cents]);
}

// Identical lines can be legitimate repeated purchases. Count occurrences in each
// import so an already imported statement is idempotent without losing repeats.
export function newTransactions(records, existing) {
  const counts = new Map();
  const usedIds = new Set(existing.map(t => t.id));
  for (const t of existing) {
    const key = transactionKey(t);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const seen = new Map();
  return records.flatMap(t => {
    const key = transactionKey(t);
    const occurrence = (seen.get(key) || 0) + 1;
    seen.set(key, occurrence);
    if (occurrence <= (counts.get(key) || 0)) return [];
    let suffix = occurrence;
    let id = JSON.stringify([key, suffix]);
    while (usedIds.has(id)) id = JSON.stringify([key, ++suffix]);
    usedIds.add(id);
    return [{ ...t, id, category: "" }];
  });
}
