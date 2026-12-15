# E-Voting Ketua Paguyuban

Next.js (App Router) + Tailwind CSS + Supabase (PostgreSQL + Realtime).

| Halaman | Alamat | Akses |
|---|---|---|
| Voting warga | `/` | Nomor rumah + token KK |
| Live count | `/dashboard` | Publik |
| Panel panitia | `/admin` (login di `/admin/login`) | Email + password |

## Menjalankan secara lokal

Butuh Node.js 20.9 atau lebih baru dan satu proyek Supabase (paket gratis bisa dipakai untuk mulai).

1. Buat proyek di supabase.com.
2. Di **SQL Editor**, jalankan `supabase/schema.sql`, lalu `supabase/storage.sql` (untuk unggah foto).
3. Di **Authentication > Users > Add user**, buat akun panitia (centang *Auto Confirm User*).
4. Ganti email di `supabase/add-admin.sql`, lalu jalankan di SQL Editor.
5. Disarankan: di pengaturan Authentication, matikan pendaftaran user baru (*sign ups*).
6. Salin konfigurasi, lalu isi URL proyek dan anon/publishable key:
   ```bash
   cp .env.local.example .env.local
   ```
   Jangan pernah memakai `service_role` / secret key di sini.
7. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
   Buka http://localhost:3000. Dari HP di Wi-Fi yang sama: `http://<IP-komputer>:3000`
   (jika halaman tidak merespons di mode dev, pakai `npm run build && npm start`).

Untuk hari-H, deploy misalnya ke Vercel dan isi dua environment variable yang sama.

## Alur panitia
1. Tab **Kandidat**: tambah minimal 2 kandidat.
2. Tab **Pemilih**: tempel daftar rumah atau import CSV, token dibuat otomatis. Unduh CSV atau cetak kartu token.
3. Tab **Sesi**: buka voting. Jam tutup otomatis bersifat opsional.
4. Selesai voting, tekan **Tutup Voting** (atau **Finalisasi Status Rumah** bila tertutup otomatis).
5. Setelah simulasi, gunakan **Reset Data Simulasi**.

## Keamanan dan kerahasiaan

- **1 KK = 1 suara:** `cast_vote` mengubah `has_voted` dengan satu `UPDATE ... WHERE has_voted = false`,
  sehingga hanya satu kiriman yang bisa berhasil. Suara ditambah dalam transaksi yang sama.
  Fungsi database dipilih, bukan trigger, karena trigger memerlukan tabel yang mencatat rumah -> kandidat.
- **Tidak ada catatan siapa memilih siapa.** `voted_at` dibulatkan ke jam.
- **Status rumah diumumkan per kelompok 5 (acak).** Kalau diperbarui seketika, penonton bisa mencocokkan
  "rumah A1 baru berubah" dengan "kandidat 2 baru naik". Status pertama muncul pada suara ke-10, dan semuanya
  lengkap saat voting ditutup. Jumlah suara tetap real-time. Untuk mengubah:
  `update election_settings set reveal_batch = 1;` (1 = seketika, tidak disarankan).
- **RLS:** publik hanya bisa membaca kandidat, pengaturan, dan status rumah. Tabel `voters` (berisi token) khusus
  admin. Admin tidak diberi hak mengubah `vote_count` atau `has_voted`.

### Batasan yang perlu diketahui panitia
- Admin mengetahui semua token, jadi secara teknis bisa memilih atas nama KK yang belum memilih.
  Minta warga mengecek status rumahnya di dashboard, dan bagikan token dalam amplop tertutup.
- Pemilik proyek Supabase (atau admin yang terus memantau saat suara masuk) secara teori masih bisa
  mencocokkan waktu. Sistem ini cocok untuk tingkat paguyuban, bukan pemilu resmi.
- Tidak ada pembatasan percobaan token selain batas bawaan Supabase. Token 8 karakter acak sulit ditebak.
- Paket gratis Supabase membatasi koneksi Realtime serentak dan menjeda proyek yang lama tidak aktif.
  Cek batas terbaru sebelum hari-H. Dashboard tetap memuat ulang data tiap 15 detik sebagai cadangan.

## Cek sebelum hari-H (wajib)
Lakukan dengan data percobaan, lalu reset.
- [ ] Login dan memilih dari HP; dashboard di perangkat lain berubah tanpa refresh.
- [ ] Token yang sama dipakai lagi (dan di dua HP sekaligus): hanya satu suara terhitung.
- [ ] Token rumah lain ditolak.
- [ ] Sebelum dibuka dan setelah ditutup, warga tidak bisa memilih.
- [ ] Akun non-admin tidak bisa masuk `/admin`.
- [ ] Tambah, edit, hapus kandidat; unggah foto; import CSV; unduh CSV; cetak kartu.
- [ ] Setelah 10 suara, 5 rumah tampil "Sudah"; setelah ditutup, semua tampil.
- [ ] Reset mengembalikan suara ke nol.

## Struktur folder
```
evoting-paguyuban/
├── app/
│   ├── layout.tsx, globals.css
│   ├── page.tsx               # voting warga
│   ├── dashboard/page.tsx     # live count
│   └── admin/
│       ├── page.tsx           # panel panitia
│       └── login/page.tsx
├── components/
│   ├── CandidatePhoto.tsx, ConfirmModal.tsx, StatusBadge.tsx
│   └── admin/                 # SessionControl, CandidateManager, VoterManager
├── lib/                       # supabase.ts, types.ts, useDashboard.ts
├── supabase/                  # schema.sql, storage.sql, add-admin.sql
└── .env.local.example, package.json, tsconfig.json, postcss.config.mjs
```
