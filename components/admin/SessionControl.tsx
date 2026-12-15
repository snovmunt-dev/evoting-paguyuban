"use client";

import { useState } from "react";
import ConfirmModal from "@/components/ConfirmModal";
import StatusBadge from "@/components/StatusBadge";
import { supabase } from "@/lib/supabase";
import type { Dashboard } from "@/lib/types";

type Action = "open" | "close" | "reset";

export default function SessionControl({ data, refresh }: { data: Dashboard; refresh: () => void }) {
  const { election, candidates, houses } = data;
  const votes = candidates.reduce((s, c) => s + c.vote_count, 0);
  const [endTime, setEndTime] = useState("");
  const [title, setTitle] = useState(election.title);
  const [confirmText, setConfirmText] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function run() {
    setBusy(true); setMessage("");
    const { error } =
      action === "reset"
        ? await supabase.rpc("reset_election", { p_confirm: confirmText })
        : await supabase.rpc("set_election_status", {
            p_status: action === "open" ? "open" : "closed",
            p_end_time: action === "open" && endTime ? new Date(endTime).toISOString() : null,
          });
    setBusy(false); setAction(null); setConfirmText("");
    if (error) setMessage(error.message);
    refresh();
  }

  async function saveTitle(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("election_settings").update({ title }).eq("id", 1);
    setMessage(error ? error.message : "Judul disimpan.");
    refresh();
  }

  return (
    <div className="space-y-4">
      {message && <p role="status" className="alert-info">{message}</p>}

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Sesi Voting</h2>
          <StatusBadge status={election.status} />
        </div>
        <p className="text-sm text-slate-600">
          {candidates.length} kandidat · {houses.length} KK · {votes} suara masuk
          {election.end_time && <> · selesai {new Date(election.end_time).toLocaleString("id-ID")}</>}
        </p>
        {election.status !== "open" ? (
          <>
            <label className="block text-sm font-medium">
              Tutup otomatis pada (opsional)
              <input type="datetime-local" className="input mt-1" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </label>
            <button className="btn-primary w-full" onClick={() => setAction("open")}>
              {election.status === "closed" ? "Buka Kembali Voting" : "Buka Voting"}
            </button>
          </>
        ) : null}
        {/* status "closed" karena waktu habis tetap perlu tombol tutup agar status rumah diumumkan penuh */}
        {election.status !== "not_started" && (
          <button className="btn-danger w-full" onClick={() => setAction("close")}>
            {election.status === "open" ? "Tutup Voting" : "Finalisasi Status Rumah"}
          </button>
        )}
      </section>

      <form onSubmit={saveTitle} className="card space-y-3">
        <h2 className="font-bold">Judul Pemilihan</h2>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <button className="btn-ghost">Simpan Judul</button>
      </form>

      <section className="card space-y-3 border-red-200">
        <h2 className="font-bold text-red-700">Reset Data Simulasi</h2>
        <p className="text-sm text-slate-600">
          Menghapus semua suara dan status memilih. Kandidat, data KK, dan token tetap ada. Hanya bisa saat voting tidak berlangsung.
        </p>
        <button className="btn-ghost" disabled={election.status === "open"} onClick={() => setAction("reset")}>Reset...</button>
      </section>

      {action === "reset" && (
        <ConfirmModal title="Reset semua suara?" confirmLabel="Reset" danger busy={busy} onConfirm={run}
          onCancel={() => { setAction(null); setConfirmText(""); }}>
          <p>{votes} suara akan dihapus permanen. Ketik <b>RESET</b> untuk melanjutkan.</p>
          <input className="input mt-3" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} aria-label="Ketik RESET" />
        </ConfirmModal>
      )}
      {(action === "open" || action === "close") && (
        <ConfirmModal title={action === "open" ? "Buka voting?" : "Tutup voting?"} confirmLabel="Ya" busy={busy}
          danger={action === "close"} onConfirm={run} onCancel={() => setAction(null)}>
          {action === "open" ? "Warga akan bisa memberikan suara." : "Warga tidak bisa lagi memberikan suara."}
        </ConfirmModal>
      )}
    </div>
  );
}
