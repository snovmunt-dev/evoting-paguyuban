"use client";

import { useCallback, useEffect, useState } from "react";
import ConfirmModal from "@/components/ConfirmModal";
import { supabase } from "@/lib/supabase";
import { formatToken, type Voter } from "@/lib/types";

/** Ambil nomor rumah dari teks/CSV: satu per baris, hanya kolom pertama yang dipakai. */
function parseHouses(text: string) {
  const list = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((line) => line.split(/[,;\t]/)[0].replace(/["\s]/g, "").toUpperCase())
    .filter((h) => /[A-Z0-9]/.test(h) && !/^(HOUSE_?BLOCK|NOMOR_?(RUMAH)?|RUMAH|BLOK)$/.test(h));
  return [...new Set(list)];
}

export default function VoterManager() {
  const [voters, setVoters] = useState<Voter[]>([]);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "voted" | "pending">("all");
  const [confirm, setConfirm] = useState<{ voter: Voter; kind: "delete" | "token" } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const all: Voter[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("voters")
        .select("id, house_block, token_code, has_voted, voted_at").order("house_block").range(from, from + 999);
      if (error) return setMessage(error.message);
      all.push(...(data as Voter[]));
      if (data.length < 1000) break;
    }
    setVoters(all);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const houses = parseHouses(input);
    if (!houses.length) return setMessage("Tidak ada nomor rumah yang valid.");
    setBusy(true);
    // token dibuat otomatis oleh database; rumah yang sudah terdaftar dilewati
    const { error } = await supabase.from("voters")
      .upsert(houses.map((house_block) => ({ house_block })), { onConflict: "house_key", ignoreDuplicates: true });
    setBusy(false);
    if (error) return setMessage(error.message);
    setMessage(`${houses.length} baris diproses (rumah yang sudah terdaftar dilewati).`);
    setInput("");
    load();
  }

  async function runConfirm() {
    if (!confirm) return;
    const { voter, kind } = confirm;
    let error;
    if (kind === "delete") ({ error } = await supabase.from("voters").delete().eq("id", voter.id));
    else {
      const { data: token_code, error: e } = await supabase.rpc("generate_token");
      error = e ?? (await supabase.from("voters").update({ token_code }).eq("id", voter.id)).error;
    }
    setConfirm(null);
    setMessage(error ? error.message : "Berhasil.");
    load();
  }

  function exportCsv() {
    const rows = [["nomor_rumah", "token", "status"],
      ...voters.map((v) => [v.house_block, formatToken(v.token_code), v.has_voted ? "Sudah Vote" : "Belum Vote"])];
    // awali sel berbahaya dengan ' agar tidak dieksekusi sebagai rumus di Excel
    const csv = rows.map((r) => r.map((c) => `"${(/^[=+\-@]/.test(c) ? "'" + c : c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "token-pemilih.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const shown = voters.filter((v) =>
    v.house_block.includes(search.toUpperCase().trim()) &&
    (filter === "all" || (filter === "voted") === v.has_voted));
  const voted = voters.filter((v) => v.has_voted).length;

  return (
    <div className="space-y-4">
      {message && <p role="status" className="alert-info print:hidden">{message}</p>}

      <form onSubmit={add} className="card space-y-3 print:hidden">
        <h2 className="font-bold">Tambah / Import Rumah</h2>
        <textarea className="input min-h-28 font-mono uppercase" placeholder={"Satu rumah per baris:\nA-1\nA-2"}
          aria-label="Daftar nomor rumah" value={input} onChange={(e) => setInput(e.target.value)} />
        <label className="block text-sm font-medium">
          atau import file CSV (kolom pertama = nomor rumah)
          <input type="file" accept=".csv,.txt" className="mt-1 block w-full text-sm"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setInput(parseHouses(await f.text()).join("\n"));
              e.target.value = "";
            }} />
        </label>
        <button className="btn-primary" disabled={busy || !input.trim()}>Generate Token</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-sm text-slate-600">{voters.length} KK · {voted} sudah · {voters.length - voted} belum</p>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={exportCsv} disabled={!voters.length}>Unduh CSV</button>
          <button className="btn-ghost" onClick={() => window.print()} disabled={!shown.length}>Cetak Kartu</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 print:hidden">
        <input className="input" placeholder="Cari rumah" aria-label="Cari rumah" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" aria-label="Filter status" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="all">Semua</option>
          <option value="voted">Sudah Vote</option>
          <option value="pending">Belum Vote</option>
        </select>
      </div>

      <ul className="space-y-2 print:hidden">
        {shown.map((v) => (
          <li key={v.id} className="card flex flex-wrap items-center justify-between gap-2 !p-3">
            <div>
              <b>{v.house_block}</b>
              <span className="ml-3 font-mono text-sm tracking-wider">{formatToken(v.token_code)}</span>
              <p className={`text-xs ${v.has_voted ? "text-emerald-700" : "text-slate-500"}`}>{v.has_voted ? "✓ Sudah Vote" : "Belum Vote"}</p>
            </div>
            {!v.has_voted && (
              <div className="flex gap-2">
                <button className="btn-ghost" onClick={() => setConfirm({ voter: v, kind: "token" })}>Token baru</button>
                <button className="btn-ghost text-red-600" onClick={() => setConfirm({ voter: v, kind: "delete" })}>Hapus</button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* Hanya muncul saat dicetak: kartu token untuk digunting dan dibagikan */}
      <div className="hidden grid-cols-3 gap-2 print:grid">
        {shown.filter((v) => !v.has_voted).map((v) => (
          <div key={v.id} className="break-inside-avoid border border-dashed border-slate-500 p-3 text-center">
            <p className="text-xs">Pemilihan Ketua Paguyuban</p>
            <p className="font-bold">Rumah {v.house_block}</p>
            <p className="font-mono text-lg tracking-widest">{formatToken(v.token_code)}</p>
            <p className="text-[10px]">Rahasia. Satu KK satu suara.</p>
          </div>
        ))}
      </div>

      {confirm && (
        <ConfirmModal title={confirm.kind === "delete" ? "Hapus data KK?" : "Buat token baru?"} confirmLabel="Ya"
          danger={confirm.kind === "delete"} onConfirm={runConfirm} onCancel={() => setConfirm(null)}>
          Rumah <b>{confirm.voter.house_block}</b>.{confirm.kind === "token" && " Token lama tidak berlaku lagi."}
        </ConfirmModal>
      )}
    </div>
  );
}
