-- Bucket foto kandidat: publik boleh melihat, hanya admin yang boleh mengunggah.
-- Jalankan setelah schema.sql.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('candidates', 'candidates', true, 2097152, array['image/jpeg','image/png','image/webp']);

create policy "admin unggah foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'candidates' and public.is_admin());
create policy "admin lihat foto" on storage.objects for select to authenticated
  using (bucket_id = 'candidates' and public.is_admin());
create policy "admin hapus foto" on storage.objects for delete to authenticated
  using (bucket_id = 'candidates' and public.is_admin());
