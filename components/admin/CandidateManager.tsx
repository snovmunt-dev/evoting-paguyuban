"use client";

import { useState } from "react";
import CandidatePhoto from "@/components/CandidatePhoto";
import ConfirmModal from "@/components/ConfirmModal";
import { supabase } from "@/lib/supabase";
import type { Candidate, Dashboard } from "@/lib/types";

const empty = { id: "", number: "", name: "", photo_url: "", vision_mission: "" };

export default function CandidateManager({ data, refresh }: { data: Dashboard; refresh: () => void }) {
  const [form, setForm] = useState(empty);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [toDelete, setToDelete] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const locked = data.election.status === "open" || data.candidates.some((c) => c.vote_count > 0);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });
  const clear = () => { setForm(empty); setFile(null); setFileKey((k) => k + 1); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    let photo_url = form.photo_url.trim() || null;
    if (file) {
      const path = `${crypto.randomUUID()}.${file.name.split(".").pop()}`;
      const { error } = await supabase.storage.from("candidates").upload(path, file);
      if (error) {
        setBusy(false);
        const hint = /bucket not found/i.test(error.message)
          ? "Penyimpanan foto belum disiapkan: jalankan supabase/storage.sql di Supabase SQL Editor. Sementara itu, tempel URL foto di kolom di bawahnya."
          : /row-level security|unauthorized/i.test(error.message)
            ? "Akun ini belum terdaftar sebagai panitia (cek supabase/add-admin.sql) atau jalankan ulang supabase/storage.sql."
            : /mime|type/i.test(error.message) ? "Format foto harus JPG, PNG, atau WebP." : /size|large/i.test(error.message) ? "Ukuran foto melebihi 2 MB." : error.message;
        return setError(`Gagal unggah foto: ${hint}`);
      }
      photo_url = supabase.storage.from("candidates").getPublicUrl(path).data.publicUrl;
    }
    const row = { number: Number(form.number), name: form.name.trim(), photo_url, vision_mission: form.vision_mission.trim() };
    const { error } = form.id
      ? await supabase.from("candidates").update(row).eq("id", form.id)
      : await supabase.from("candidates").insert(row);
    setBusy(false);
    if (error) return setError(error.code === "23505" ? "Nomor urut sudah dipakai." : error.message);
    clear();
    refresh();
  }

  async function remove() {
    if (!toDelete) return;
    const { error } = await supabase.from("candidates").delete().eq("id", toDelete.id);
    setToDelete(null);
    if (error) setError(error.message);
    refresh();
  }

  return (
    <div className="space-y-4">
      {locked && <p className="alert-info">Data kandidat terkunci karena voting berlangsung atau sudah ada suara masuk.</p>}
      {error && <p role="alert" className="alert-error">{error}</p>}

      <form onSubmit={save} className="card">
        <fieldset disabled={locked || busy} className="space-y-3 disabled:opacity-60">
          <h2 className="font-bold">{form.id ? "Edit Kandidat" : "Tambah Kandidat"}</h2>
          <div className="grid grid-cols-[6rem_1fr] gap-3">
            <input className="input" type="number" min={1} placeholder="No." aria-label="Nomor urut" value={form.number} onChange={set("number")} required />
            <input className="input" placeholder="Nama lengkap" aria-label="Nama lengkap" value={form.name} onChange={set("name")} required />
          </div>
          <textarea className="input min-h-32" placeholder={"Visi: ...\nMisi: ..."} aria-label="Visi dan misi" value={form.vision_mission} onChange={set("vision_mission")} required />
          <label className="block text-sm font-medium">
            Unggah foto (JPG/PNG/WebP, maks. 2 MB)
            <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full text-sm"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <input className="input" type="url" placeholder="atau tempel URL foto" aria-label="URL foto" value={form.photo_url} onChange={set("photo_url")} />
          <div className="flex gap-2">
            <button className="btn-primary">{busy ? "Menyimpan..." : "Simpan"}</button>
            {form.id && <button type="button" className="btn-ghost" onClick={clear}>Batal</button>}
          </div>
        </fieldset>
      </form>

      {data.candidates.map((c) => (
        <div key={c.id} className="card flex items-center gap-3">
          <CandidatePhoto url={c.photo_url} name={c.name} className="size-14 shrink-0 rounded-full" />
          <p className="min-w-0 flex-1 truncate font-semibold">{c.number}. {c.name}</p>
          <button className="btn-ghost" disabled={locked}
            onClick={() => { clear(); setForm({ ...c, number: String(c.number), photo_url: c.photo_url ?? "" }); window.scrollTo({ top: 0 }); }}>
            Edit
          </button>
          <button className="btn-ghost text-red-600" disabled={locked} onClick={() => setToDelete(c)}>Hapus</button>
        </div>
      ))}

      {toDelete && (
        <ConfirmModal title="Hapus kandidat?" confirmLabel="Hapus" danger onConfirm={remove} onCancel={() => setToDelete(null)}>
          {toDelete.number}. {toDelete.name} akan dihapus.
        </ConfirmModal>
      )}
    </div>
  );
}
