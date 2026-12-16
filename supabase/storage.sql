-- Bucket foto kandidat: publik boleh melihat, hanya admin yang boleh mengunggah.
-- Jalankan SETELAH schema.sql. Aman dijalankan berulang kali.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('candidates', 'candidates', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin unggah foto" on storage.objects;
drop policy if exists "admin lihat foto" on storage.objects;
drop policy if exists "admin hapus foto" on storage.objects;

create policy "admin unggah foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'candidates' and public.is_admin());
create policy "admin lihat foto" on storage.objects for select to authenticated
  using (bucket_id = 'candidates' and public.is_admin());
create policy "admin hapus foto" on storage.objects for delete to authenticated
  using (bucket_id = 'candidates' and public.is_admin());

-- Pemeriksaan: harus menampilkan 1 baris dengan public = true
select id, public, file_size_limit from storage.buckets where id = 'candidates';
