// Parser + validator CSV data pemilih. Struktur kolom mengikuti tabel `voters`:
//   house_block (wajib), token_code (opsional, kosong = dibuat otomatis oleh database).
// Kolom has_voted / voted_at sengaja TIDAK bisa diimpor: status memilih hanya boleh berubah lewat voting.

export type PreviewRow = {
  line: number; // nomor baris di file (header = baris 1)
  house: string;
  token: string | null;
  status: "new" | "exists" | "error";
  note: string;
};

export const TEMPLATE_CSV = "house_block,token_code\r\nA-1,\r\nA-2,K7M2QX9P\r\n";

const HOUSE_HEADERS = ["houseblock", "nomorrumah", "norumah", "rumah", "blok", "nomorrumahblok"];
const TOKEN_HEADERS = ["tokencode", "token", "kodetoken", "kodeunik", "kode"];
const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

export const normHouse = (s: string) => s.replace(/\s+/g, "").toUpperCase();
export const houseKey = (s: string) => normHouse(s).replace(/[^A-Z0-9]/g, "");
export const normToken = (s: string) => s.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

/** Parser CSV (kutip ganda, koma/titik koma/tab sebagai pemisah, BOM, CRLF). */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const head = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => head.split(ch).length - 1;
  const delim = [",", ";", "\t"].reduce((best, d) => (count(d) > count(best) ? d : best), ",");

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export type Validation = { rows: PreviewRow[]; fatal?: string };

export function validateVoterCsv(
  table: string[][],
  existing: { house_block: string; token_code: string }[],
): Validation {
  if (!table.length) return { rows: [], fatal: "File kosong." };

  // Deteksi header; tanpa header: kolom 1 = nomor rumah, kolom 2 = token.
  const first = table[0].map(squash);
  const hIdx = first.findIndex((c) => HOUSE_HEADERS.includes(c));
  const tIdx = first.findIndex((c) => TOKEN_HEADERS.includes(c));
  const hasHeader = hIdx >= 0 || tIdx >= 0;
  if (hasHeader && hIdx < 0) return { rows: [], fatal: "Kolom nomor rumah tidak ditemukan. Gunakan header house_block." };
  const houseCol = hasHeader ? hIdx : 0;
  const tokenCol = hasHeader ? tIdx : table[0].length > 1 ? 1 : -1;

  const data = table.map((cells, i) => ({ cells, line: i + 1 })).slice(hasHeader ? 1 : 0)
    .filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (!data.length) return { rows: [], fatal: "Tidak ada baris data." };
  if (data.length > 1000) return { rows: [], fatal: "Maksimal 1000 baris per file." };

  const dbHouse = new Set(existing.map((v) => houseKey(v.house_block)));
  const dbToken = new Set(existing.map((v) => normToken(v.token_code)));
  const fileHouse = new Map<string, number>();
  const fileToken = new Map<string, number>();

  const rows = data.map(({ cells, line }): PreviewRow => {
    const house = normHouse(cells[houseCol] ?? "");
    const rawToken = tokenCol >= 0 ? (cells[tokenCol] ?? "") : "";
    const token = rawToken.trim() ? normToken(rawToken) : null;
    const err = (note: string): PreviewRow => ({ line, house, token, status: "error", note });

    if (!house || !/[A-Z0-9]/.test(house)) return err("Nomor rumah kosong/tidak valid");
    if (house.length > 20) return err("Nomor rumah terlalu panjang (maks. 20 karakter)");
    const key = houseKey(house);
    if (token && !/^[A-Z0-9]{6,12}$/.test(token)) return err("Token harus 6–12 huruf/angka");
    if (fileHouse.has(key)) return err(`Rumah ganda di file (sama dengan baris ${fileHouse.get(key)})`);
    fileHouse.set(key, line);
    if (dbHouse.has(key)) return { line, house, token, status: "exists", note: "Sudah terdaftar, dilewati" };
    if (token) {
      if (fileToken.has(token)) return err(`Token ganda di file (sama dengan baris ${fileToken.get(token)})`);
      if (dbToken.has(token)) return err("Token sudah dipakai rumah lain");
      fileToken.set(token, line);
    }
    return { line, house, token, status: "new", note: token ? "Token dari file" : "Token dibuat otomatis" };
  });
  return { rows };
}
