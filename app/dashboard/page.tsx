"use client";

import CandidateInfo from "@/components/CandidateInfo";
import CandidatePhoto from "@/components/CandidatePhoto";
import StatusBadge from "@/components/StatusBadge";
import { useDashboard } from "@/lib/useDashboard";

const percent = (n: number, total: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);

export default function DashboardPage() {
  const { data, error, live } = useDashboard();
  if (!data) return <p className={error ? "alert-error" : "text-center text-slate-500"}>{error || "Memuat..."}</p>;

  const { election, candidates, houses } = data;
  const votes = candidates.reduce((sum, c) => sum + c.vote_count, 0);
  const participation = percent(votes, houses.length);
  const max = Math.max(1, ...candidates.map((c) => c.vote_count));
  const published = houses.filter((h) => h.has_voted).length;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">{election.title}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <span className={`size-2 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} />
            {live ? "Live" : "Diperbarui berkala"}
          </p>
        </div>
        <StatusBadge status={election.status} />
      </div>
      {error && <p className="alert-error">{error}</p>}

      <section className="card">
        <p className="text-sm text-slate-500">Partisipasi warga</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{participation}%</p>
        <p className="text-sm text-slate-600">{votes} suara masuk dari {houses.length} KK terdaftar</p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar"
          aria-valuenow={participation} aria-valuemin={0} aria-valuemax={100} aria-label="Partisipasi">
          <div className="h-full bg-emerald-600 transition-all duration-700" style={{ width: `${participation}%` }} />
        </div>
      </section>

      <section className="card">
        <h2 className="font-bold">Grafik Perolehan Suara</h2>
        <div className="mt-4 flex h-52 items-end gap-3 border-b border-slate-300">
          {candidates.map((c) => (
            <CandidateInfo key={c.id} candidate={c} totalVotes={votes} focusable={false}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              <span className="mb-1 text-sm font-bold tabular-nums">{c.vote_count}</span>
              <div className="w-full max-w-16 rounded-t-md bg-emerald-600 transition-all duration-700"
                style={{ height: `${(c.vote_count / max) * 85}%` }} />
            </CandidateInfo>
          ))}
        </div>
        <div className="mt-2 flex gap-3 text-center text-xs font-medium text-slate-600">
          {candidates.map((c) => <span key={c.id} className="min-w-0 flex-1">No. {c.number}</span>)}
        </div>
      </section>

      <div className="space-y-2">
      <p className="text-xs leading-snug text-slate-500">Arahkan kursor ke kandidat (di HP: tekan dan tahan) untuk melihat visi dan misi.</p>
      <section className="grid gap-3 sm:grid-cols-2">
        {candidates.map((c) => (
          <CandidateInfo key={c.id} candidate={c} totalVotes={votes}
            className="card flex cursor-help items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
            <CandidatePhoto url={c.photo_url} name={c.name} className="size-14 shrink-0 rounded-full text-lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-emerald-700">No. {c.number}</p>
              <p className="truncate font-bold">{c.name}</p>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-2xl font-bold">{c.vote_count}</p>
              <p className="text-xs text-slate-500">{percent(c.vote_count, votes)}%</p>
            </div>
          </CandidateInfo>
        ))}
      </section>
      </div>

      <section className="card">
        <h2 className="font-bold">Partisipasi per Rumah</h2>
        <p className="mt-1 text-xs text-slate-500">
          Demi kerahasiaan, status rumah diperbarui per kelompok (bisa tertinggal dari jumlah suara) dan lengkap setelah
          voting ditutup. Saat ini tampil {published} dari {votes} rumah yang sudah memilih.
        </p>
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {houses.map((h) => (
            <li key={h.house_block}
              className={`rounded-lg px-2 py-2 text-center text-xs ${h.has_voted ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
              <b className="block text-sm">{h.house_block}</b>
              {h.has_voted ? "✓ Sudah" : "Belum"}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
