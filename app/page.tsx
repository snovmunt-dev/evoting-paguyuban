"use client";

import Link from "next/link";
import { useState } from "react";
import CandidatePhoto from "@/components/CandidatePhoto";
import ConfirmModal from "@/components/ConfirmModal";
import StatusBadge from "@/components/StatusBadge";
import { supabase } from "@/lib/supabase";
import type { Candidate } from "@/lib/types";
import { useDashboard } from "@/lib/useDashboard";

const messages: Record<string, string> = {
  invalid: "Nomor rumah atau kode token tidak cocok. Periksa kembali atau hubungi panitia.",
  already_voted: "Hak suara untuk KK ini sudah digunakan.",
  not_open: "Voting belum dibuka atau sudah ditutup.",
  bad_candidate: "Kandidat tidak ditemukan. Muat ulang halaman.",
  network: "Koneksi bermasalah. Coba lagi.",
};

export default function VotePage() {
  const { data, error: loadError } = useDashboard();
  const [house, setHouse] = useState("");
  const [token, setToken] = useState("");
  const [voterHouse, setVoterHouse] = useState<string | null>(null); // terisi = sudah login
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const logout = () => {
    setVoterHouse(null); setSelected(null); setHouse(""); setToken(""); setDone(false); setError("");
  };

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const { data, error } = await supabase.rpc("check_voter", { p_house: house, p_token: token });
    setBusy(false);
    if (error) return setError(messages.network);
    if (!data.ok) return setError(messages[data.code]);
    setVoterHouse(data.house_block);
  }

  async function vote() {
    if (!selected) return;
    setBusy(true); setError("");
    const { data, error } = await supabase.rpc("cast_vote", { p_house: house, p_token: token, p_candidate: selected.id });
    setBusy(false);
    setSelected(null);
    // Jika jaringan putus, suara mungkin sudah tersimpan; menekan lagi aman (tidak akan terhitung dua kali).
    if (error) return setError(messages.network);
    if (!data.ok) return setError(messages[data.code]);
    setToken("");
    setDone(true);
  }

  if (!data) return <p className={loadError ? "alert-error" : "text-center text-slate-500"}>{loadError || "Memuat..."}</p>;
  const { election, candidates } = data;

  if (done) {
    return (
      <div className="card mx-auto max-w-sm text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-700">✓</div>
        <h1 className="mt-3 text-xl font-bold">Suara Anda sudah tersimpan</h1>
        <p className="mt-1 text-sm text-slate-600">Terima kasih. Pilihan Anda dirahasiakan.</p>
        <div className="mt-5 grid gap-2">
          <Link href="/dashboard" className="btn-primary">Lihat Hasil Live</Link>
          <button className="btn-ghost" onClick={logout}>Selesai</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h1 className="mb-2 text-xl font-bold">{election.title}</h1>
        <StatusBadge status={election.status} />
      </div>

      {error && <p role="alert" className="alert-error">{error}</p>}

      {election.status !== "open" ? (
        <div className="card text-center text-sm text-slate-600">
          {election.status === "not_started" ? "Voting belum dibuka oleh panitia." : "Voting sudah ditutup."}
          <Link href="/dashboard" className="btn-ghost mt-3">Lihat Dashboard</Link>
        </div>
      ) : !voterHouse ? (
        <form onSubmit={login} className="card mx-auto max-w-sm space-y-3">
          <label className="block text-sm font-medium">
            Nomor Rumah / Blok
            <input className="input mt-1 uppercase" value={house} onChange={(e) => setHouse(e.target.value)}
              placeholder="A-12" autoCapitalize="characters" autoComplete="off" required />
          </label>
          <label className="block text-sm font-medium">
            Kode Unik KK (Token)
            <input className="input mt-1 font-mono uppercase tracking-widest" value={token} onChange={(e) => setToken(e.target.value)}
              placeholder="XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={12} required />
          </label>
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Memeriksa..." : "Masuk"}</button>
        </form>
      ) : (
        <>
          <div className="flex items-center justify-between text-sm">
            <span>Rumah <b>{voterHouse}</b>. Pilih satu kandidat.</span>
            <button className="font-medium text-slate-500 underline" onClick={logout}>Keluar</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {candidates.map((c) => (
              <article key={c.id} className="card flex flex-col overflow-hidden !p-0">
                <CandidatePhoto url={c.photo_url} name={c.name} className="aspect-[4/3] w-full text-5xl" />
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-sm font-semibold text-emerald-700">No. Urut {c.number}</p>
                  <h2 className="text-lg font-bold">{c.name}</h2>
                  <p className="mt-2 flex-1 whitespace-pre-line text-sm text-slate-600">{c.vision_mission}</p>
                  <button className="btn-primary mt-4 w-full" onClick={() => { setError(""); setSelected(c); }}>
                    Pilih No. {c.number}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {selected && (
        <ConfirmModal title="Konfirmasi Pilihan" confirmLabel="Ya, Saya Yakin" busy={busy} onConfirm={vote} onCancel={() => setSelected(null)}>
          Apakah Anda yakin memilih <b>Kandidat No. {selected.number} ({selected.name})</b>? Pilihan tidak dapat diubah.
        </ConfirmModal>
      )}
    </div>
  );
}
