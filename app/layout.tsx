import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "E-Voting Paguyuban",
  description: "Pemilihan Ketua Paguyuban Cluster Perumahan",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white print:hidden">
          <nav className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-bold text-emerald-800">E-Voting Paguyuban</Link>
            <div className="flex gap-4 text-sm font-medium text-slate-600">
              <Link href="/">Pilih</Link>
              <Link href="/dashboard">Hasil Live</Link>
              <Link href="/admin">Panitia</Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
        <Analytics />
      </body>
    </html>
  );
}
