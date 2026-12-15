"use client";

import { useState } from "react";
import { parseCsv, TEMPLATE_CSV, validateVoterCsv, type PreviewRow } from "@/lib/csv";
import { supabase } from "@/lib/supabase";
import type { Voter } from "@/lib/types";

const CHUNK = 200;

export default function CsvImport({ existing, onDone }: { existing: Voter[]; onDone: (message: string) => void }) {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reset = () => { setRows(null); setFileName(""); setError(""); setFileKey((k) => k + 1); };

  function downloadTemplate() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv;charset=utf-8" }));
    a.download = "template-pemilih.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setRows(null); setError("");
    if (!file) return;
    if (file.size > 1_000_000) return setError("Ukuran file maksimal 1 MB.");
    setFileName(file.name);
    const result = validateVoterCsv(parseCsv(await file.text()), existing);
    if (result.fatal) return setError(result.fatal);
    setRows(result.rows);
  }

  async function upload() {
    if (!rows) return;
    const fresh = rows.filter((r) => r.status === "new");
    setBusy(true); setError("");
    let saved = 0;
    // Dua kelompok: dengan token dari file, dan tanpa token (token dibuat otomatis oleh database).
    const groups = [fresh.filter((r) => r.token), fresh.filter((r) => !r.token)];
    for (const group of groups) {
      for (let i = 0; i < group.length; i += CHUNK) {
        const part = group.slice(i, i + CHUNK);
        const payload = part.map((r) => (r.token ? { house_block: r.house, token_code: r.token } : { house_block: r.house }));
        const { error } = await supabase.from("voters").upsert(payload, { onConflict: "house_key", ignoreDuplicates: true });
        if (error) {
          setBusy(false);
          onDone(`Impor berhenti: ${error.message}. ${saved} KK sempat tersimpan. Ulangi unggah file yang sama, rumah yang sudah ada dilewati otomatis.`);
          return reset();
        }
        saved += part.length;
      }
    }
    setBusy(false);
    const skipped = rows.length - fresh.length;
    onDone(`${saved} KK berhasil diimpor${skipped ? `, ${skipped} baris dilewati` : ""}.`);
    reset();
  }

  const count = (s: PreviewRow["status"]) => rows?.filter((r) => r.status === s).length ?? 0;
  const problems = rows?.filter((r) => r.status !== "new") ?? [];

  return (
    <section className="card space-y-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Import dari CSV</h2>
        <button type="button" className="btn-ghost" onClick={downloadTemplate}>Unduh Template</button>
      </div>
      <p className="text-sm text-slate-600">
        Kolom: <code>house_block</code> (wajib) dan <code>token_code</code> (opsional; kosong = dibuat otomatis).
        Kolom lain, seperti <code>status</code> dari file unduhan, diabaikan. Status sudah memilih tidak bisa diimpor.
      </p>
      <input key={fileKey} type="file" accept=".csv,.txt,text/csv" className="block w-full text-sm" onChange={pick} />
      {error && <p role="alert" className="alert-error">{error}</p>}

      {rows && (
        <div className="space-y-3">
          <p className="text-sm">
            <b>{fileName}</b>: <span className="text-emerald-700">{count("new")} baru</span> ·{" "}
            <span className="text-slate-600">{count("exists")} sudah ada</span> ·{" "}
            <span className="text-red-600">{count("error")} bermasalah</span>
          </p>
          {problems.length > 0 && (
            <ul className="max-h-48 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200 text-xs">
              {problems.slice(0, 100).map((r) => (
                <li key={r.line} className="flex justify-between gap-3 px-3 py-2">
                  <span>Baris {r.line}: <b>{r.house || "(kosong)"}</b></span>
                  <span className={r.status === "error" ? "text-red-600" : "text-slate-500"}>{r.note}</span>
                </li>
              ))}
              {problems.length > 100 && <li className="px-3 py-2 text-slate-500">dan {problems.length - 100} baris lain</li>}
            </ul>
          )}
          {count("error") > 0 && <p className="alert-info">Baris bermasalah tidak diimpor. Perbaiki di file lalu unggah ulang, atau lanjutkan dengan baris yang valid.</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-primary" disabled={busy || count("new") === 0} onClick={upload}>
              {busy ? "Mengimpor..." : `Import ${count("new")} KK`}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={reset}>Batal</button>
          </div>
        </div>
      )}
    </section>
  );
}
