"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import CandidateManager from "@/components/admin/CandidateManager";
import SessionControl from "@/components/admin/SessionControl";
import VoterManager from "@/components/admin/VoterManager";
import { supabase } from "@/lib/supabase";
import { useDashboard } from "@/lib/useDashboard";

const tabs = ["Sesi", "Kandidat", "Pemilih"] as const;

export default function AdminPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Sesi");
  const { data, refresh } = useDashboard();

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const { data: isAdmin } = s.session ? await supabase.rpc("is_admin") : { data: false };
      if (isAdmin) setReady(true);
      else router.replace("/admin/login");
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/admin/login");
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  if (!ready || !data) return <p className="text-center text-slate-500">Memuat...</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <h1 className="text-xl font-bold">Panel Panitia</h1>
        <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>Logout</button>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1 print:hidden">
        {tabs.map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t}
            className={`btn ${tab === t ? "bg-white shadow-sm" : "text-slate-600"}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Sesi" && <SessionControl data={data} refresh={refresh} />}
      {tab === "Kandidat" && <CandidateManager data={data} refresh={refresh} />}
      {tab === "Pemilih" && <VoterManager />}
    </div>
  );
}
