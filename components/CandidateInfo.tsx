"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CandidatePhoto from "@/components/CandidatePhoto";
import type { Candidate } from "@/lib/types";

/**
 * Membungkus elemen apa pun agar menampilkan detail kandidat:
 *  - Desktop: kursor diarahkan (atau fokus keyboard) -> kartu mengambang di dekat elemen.
 *  - HP/tablet: tekan dan tahan -> panel dari bawah. Menggeser layar membatalkannya.
 */
type View = { mode: "hover"; rect: DOMRect } | { mode: "sheet" } | null;

const HOLD_MS = 450; // lama menahan di layar sentuh
const MOVE_TOLERANCE = 10; // px; bergeser lebih jauh dianggap menggulir

function Details({ c, totalVotes }: { c: Candidate; totalVotes: number }) {
  const pct = totalVotes ? Math.round((c.vote_count / totalVotes) * 1000) / 10 : 0;
  return (
    <>
      <div className="flex items-center gap-3">
        <CandidatePhoto url={c.photo_url} name={c.name} className="size-16 shrink-0 rounded-full text-xl" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-emerald-700">No. Urut {c.number}</p>
          <p className="text-lg font-bold leading-tight">{c.name}</p>
          <p className="text-sm tabular-nums text-slate-500">{c.vote_count} suara · {pct}%</p>
        </div>
      </div>
      <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Visi &amp; Misi</h3>
      <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{c.vision_mission || "Belum ada visi dan misi."}</p>
    </>
  );
}

type Props = {
  candidate: Candidate;
  totalVotes: number;
  className?: string;
  /** false untuk elemen dekoratif (mis. batang grafik) agar tidak menambah urutan Tab. */
  focusable?: boolean;
  children: React.ReactNode;
};

export default function CandidateInfo({ candidate, totalVotes, className = "", focusable = true, children }: Props) {
  const [view, setView] = useState<View>(null);
  const tipId = useId();
  const hold = useRef({ timer: 0, x: 0, y: 0 });
  const closeTimer = useRef(0);
  const openedAt = useRef(0);
  const lastType = useRef("mouse");
  const touchHeld = useRef(false); // jari masih menempel sejak tekan-tahan
  const guardUntil = useRef(0);

  const clearHold = () => { window.clearTimeout(hold.current.timer); hold.current.timer = 0; };
  const cancelClose = () => window.clearTimeout(closeTimer.current);
  const scheduleClose = () => {
    cancelClose();
    // jeda singkat agar kursor bisa berpindah dari kartu ke pop-up tanpa menutupnya
    closeTimer.current = window.setTimeout(() => setView((v) => (v?.mode === "hover" ? null : v)), 150);
  };

  useEffect(() => () => { window.clearTimeout(hold.current.timer); window.clearTimeout(closeTimer.current); }, []);

  const mode = view?.mode;
  useEffect(() => {
    if (!mode) return;
    const close = () => setView(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    if (mode === "hover") window.addEventListener("scroll", close, { passive: true });
    let prevOverflow = "";
    if (mode === "sheet") { prevOverflow = document.body.style.overflow; document.body.style.overflow = "hidden"; }
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
      if (mode === "sheet") document.body.style.overflow = prevOverflow;
    };
  }, [mode]);

  // Panel muncul tepat di bawah jari; saat jari diangkat, browser bisa menganggapnya ketukan pada
  // tombol/latar panel. Abaikan ketukan sampai jari terangkat (+ jeda singkat).
  const settled = () =>
    (!touchHeld.current || Date.now() - openedAt.current > 4000) && Date.now() > guardUntil.current;
  const release = () => {
    clearHold();
    if (touchHeld.current) { touchHeld.current = false; guardUntil.current = Date.now() + 400; }
  };

  const showHover = (el: HTMLElement) => setView((v) => (v?.mode === "sheet" ? v : { mode: "hover", rect: el.getBoundingClientRect() }));

  function popover(rect: DOMRect) {
    const vw = window.innerWidth, vh = window.innerHeight;
    const width = Math.min(340, vw - 16);
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), vw - width - 8);
    const below = vh - rect.bottom, above = rect.top;
    const style: React.CSSProperties = below >= 280 || below >= above
      ? { left, width, top: rect.bottom + 8, maxHeight: Math.max(160, below - 16) }
      : { left, width, bottom: vh - rect.top + 8, maxHeight: Math.max(160, above - 16) };
    return (
      <div id={tipId} role="tooltip" style={style} onPointerEnter={cancelClose} onPointerLeave={scheduleClose}
        className="pop-in fixed z-50 overflow-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <Details c={candidate} totalVotes={totalVotes} />
      </div>
    );
  }

  const sheet = (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center"
      onClick={() => { if (settled()) setView(null); }}>
      <div role="dialog" aria-modal="true" aria-label={`Detail ${candidate.name}`} onClick={(e) => e.stopPropagation()}
        className="pop-in max-h-[80vh] w-full max-w-md overflow-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl">
        <Details c={candidate} totalVotes={totalVotes} />
        <button className="btn-primary mt-4 w-full" onClick={() => { if (settled()) setView(null); }} autoFocus>Tutup</button>
      </div>
    </div>
  );

  return (
    <div
      className={className}
      tabIndex={focusable ? 0 : undefined}
      aria-describedby={view?.mode === "hover" ? tipId : undefined}
      // cegah menu "simpan gambar" dan pemilihan teks saat menahan di HP
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}
      onPointerEnter={(e) => {
        lastType.current = e.pointerType;
        if (e.pointerType === "touch") return;
        cancelClose();
        showHover(e.currentTarget);
      }}
      onPointerLeave={(e) => { clearHold(); if (e.pointerType !== "touch") scheduleClose(); }}
      onPointerDown={(e) => {
        lastType.current = e.pointerType;
        // event dari pop-up (portal) ikut menggelembung ke sini; abaikan
        if (e.pointerType !== "touch" || !e.currentTarget.contains(e.target as Node)) return;
        clearHold();
        touchHeld.current = true;
        hold.current.x = e.clientX; hold.current.y = e.clientY;
        hold.current.timer = window.setTimeout(() => {
          hold.current.timer = 0;
          openedAt.current = Date.now();
          try { navigator.vibrate?.(12); } catch { /* tidak didukung */ }
          setView({ mode: "sheet" });
        }, HOLD_MS);
      }}
      onPointerMove={(e) => {
        if (hold.current.timer && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > MOVE_TOLERANCE) clearHold();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => { if (lastType.current === "touch") e.preventDefault(); }}
      onFocus={(e) => { if (focusable && e.target === e.currentTarget && e.currentTarget.matches(":focus-visible")) showHover(e.currentTarget); }}
      onBlur={(e) => { if (e.target === e.currentTarget) setView((v) => (v?.mode === "hover" ? null : v)); }}
    >
      {children}
      {view && createPortal(view.mode === "hover" ? popover(view.rect) : sheet, document.body)}
    </div>
  );
}
