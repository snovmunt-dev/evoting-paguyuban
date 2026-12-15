import type { Status } from "@/lib/types";

const map: Record<Status, [string, string]> = {
  not_started: ["Belum Dimulai", "bg-slate-200 text-slate-700"],
  open: ["Sedang Berlangsung", "bg-emerald-100 text-emerald-800"],
  closed: ["Selesai", "bg-slate-800 text-white"],
};

export default function StatusBadge({ status }: { status: Status }) {
  const [label, style] = map[status];
  return <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${style}`}>{label}</span>;
}
