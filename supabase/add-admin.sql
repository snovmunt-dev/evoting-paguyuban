-- 1) Buat user di Supabase > Authentication > Users > Add user (centang Auto Confirm).
-- 2) Ganti email di bawah, lalu jalankan.
insert into public.admins (user_id)
select id from auth.users where email = 'panitia@contoh.com';
