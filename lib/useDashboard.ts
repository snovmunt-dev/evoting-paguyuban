"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isConfigured, supabase } from "./supabase";
import type { Dashboard } from "./types";

/** Data publik + langganan Realtime. Polling 15 detik sebagai cadangan jika koneksi putus. */
export function useDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++latest.current;
    const { data, error } = await supabase.rpc("get_dashboard");
    if (seq !== latest.current) return; // abaikan respons yang sudah usang
    if (error) setError("Gagal memuat data. Periksa koneksi internet Anda.");
    else {
      setError("");
      setData(data as Dashboard);
    }
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setError("Supabase belum dikonfigurasi (lihat .env.local.example).");
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    // gabungkan banyak event yang datang berdekatan menjadi satu pemuatan
    const queue = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 250);
    };
    refresh();

    let channel = supabase.channel(`dashboard-${Math.random().toString(36).slice(2)}`);
    for (const table of ["candidates", "house_status", "election_settings"]) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, queue);
    }
    channel.subscribe((status) => {
      setLive(status === "SUBSCRIBED");
      if (status === "SUBSCRIBED") queue(); // kejar perubahan selama terputus
    });
    const poll = setInterval(refresh, 15000);

    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [refresh]);

  return { data, error, live, refresh };
}
