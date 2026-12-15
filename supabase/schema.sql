-- =============================================================
-- E-Voting Ketua Paguyuban: skema Supabase
-- Jalankan SEKALI di Supabase > SQL Editor pada proyek baru.
-- =============================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tabel ----------
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.election_settings (
  id          int primary key default 1 check (id = 1),      -- hanya satu baris
  title       text not null default 'Pemilihan Ketua Paguyuban Cluster',
  status      text not null default 'not_started' check (status in ('not_started','open','closed')),
  start_time  timestamptz,
  end_time    timestamptz,
  -- Status "sudah memilih" per rumah diumumkan per kelompok sebesar ini (1 = langsung).
  reveal_batch int not null default 5 check (reveal_batch between 1 and 50)
);
insert into public.election_settings (id) values (1);

create table public.candidates (
  id             uuid primary key default gen_random_uuid(),
  number         int  not null unique check (number > 0),
  name           text not null check (length(trim(name)) > 0),
  photo_url      text,
  vision_mission text not null default '',
  vote_count     int  not null default 0 check (vote_count >= 0)
);

-- Token 8 karakter acak, tanpa huruf/angka yang mirip (I, O, 0, 1).
create function public.generate_token() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 karakter, tanpa bias
  bytes bytea := extensions.gen_random_bytes(8);
  result text := '';
begin
  for i in 0..7 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

create table public.voters (
  id          uuid primary key default gen_random_uuid(),
  house_block text not null check (house_block ~ '[A-Z0-9]'),
  house_key   text generated always as (regexp_replace(house_block, '[^A-Z0-9]', '', 'g')) stored unique,
  token_code  text not null unique default public.generate_token(),
  has_voted   boolean not null default false,
  voted_at    timestamptz,                               -- sengaja dibulatkan ke jam
  published   boolean not null default false             -- sudah diumumkan di dashboard?
);

-- Salinan AMAN untuk publik: tanpa token, tanpa waktu, tanpa pilihan.
create table public.house_status (
  voter_id    uuid primary key references public.voters(id) on delete cascade,
  house_block text not null,
  has_voted   boolean not null default false
);

-- ---------- Trigger ----------
create function public.normalize_voter() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.house_block := upper(regexp_replace(new.house_block, '\s+', '', 'g'));
  new.token_code  := upper(regexp_replace(new.token_code, '[^A-Za-z0-9]', '', 'g'));
  return new;
end $$;
create trigger voters_normalize before insert or update of house_block, token_code
  on public.voters for each row execute function public.normalize_voter();

-- KK yang sudah memilih tidak boleh dihapus/diubah (mencegah daftar ulang lalu memilih lagi).
create function public.guard_voter() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.has_voted then raise exception 'KK % sudah memilih, data tidak boleh dihapus', old.house_block; end if;
    return old;
  end if;
  if old.has_voted and (new.house_block, new.token_code) is distinct from (old.house_block, old.token_code) then
    raise exception 'KK % sudah memilih, data tidak boleh diubah', old.house_block;
  end if;
  return new;
end $$;
create trigger voters_guard before update or delete
  on public.voters for each row execute function public.guard_voter();

create function public.sync_house_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.house_status (voter_id, house_block) values (new.id, new.house_block)
  on conflict (voter_id) do update set house_block = excluded.house_block;
  return new;
end $$;
create trigger voters_sync after insert or update of house_block
  on public.voters for each row execute function public.sync_house_status();

-- Kandidat terkunci saat voting berlangsung atau sudah ada suara masuk.
create function public.guard_candidate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- perubahan vote_count saja (hanya bisa lewat fungsi voting/reset) selalu lolos
  if tg_op = 'UPDATE' and (new.id, new.number, new.name, new.photo_url, new.vision_mission)
       is not distinct from (old.id, old.number, old.name, old.photo_url, old.vision_mission) then
    return new;
  end if;
  if exists (select 1 from public.election_settings where status = 'open')
     or exists (select 1 from public.candidates where vote_count > 0) then
    raise exception 'Data kandidat terkunci: voting sedang berlangsung atau sudah ada suara masuk';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger candidates_guard before insert or update or delete
  on public.candidates for each row execute function public.guard_candidate();

-- ---------- Fungsi inti ----------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Umumkan status rumah per kelompok acak, agar tidak bisa dicocokkan dengan
-- naiknya angka suara. Selalu menahan minimal satu kelompok sampai voting ditutup.
create function public.publish_house_status(p_all boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  batch int;
  pending int;
begin
  perform pg_advisory_xact_lock(727001);
  select reveal_batch into batch from public.election_settings where id = 1;
  select count(*) into pending from public.voters where has_voted and not published;
  if not p_all and pending < (case when batch = 1 then 1 else batch * 2 end) then
    return;
  end if;
  with chosen as (
    update public.voters set published = true
    where id in (
      select id from public.voters where has_voted and not published
      order by random()
      limit (case when p_all then null else batch end)
    )
    returning id
  )
  update public.house_status set has_voted = true
  where voter_id in (select id from chosen);
end $$;

-- Cek login warga (tidak mengubah apa pun).
create function public.check_voter(p_house text, p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.voters;
begin
  select * into v from public.voters
  where house_key  = regexp_replace(upper(p_house), '[^A-Z0-9]', '', 'g')
    and token_code = regexp_replace(upper(p_token), '[^A-Z0-9]', '', 'g');
  if not found then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
  if v.has_voted then return jsonb_build_object('ok', false, 'code', 'already_voted'); end if;
  return jsonb_build_object('ok', true, 'house_block', v.house_block);
end $$;

-- Simpan suara secara ATOMIC. Tidak ada tabel yang mencatat rumah -> kandidat.
create function public.cast_vote(p_house text, p_token text, p_candidate uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.election_settings;
  v_id uuid;
  v_house text := regexp_replace(upper(p_house), '[^A-Z0-9]', '', 'g');
  v_token text := regexp_replace(upper(p_token), '[^A-Z0-9]', '', 'g');
begin
  -- FOR SHARE: admin baru bisa menutup sesi setelah suara yang sedang diproses selesai.
  select * into s from public.election_settings where id = 1 for share;
  if s.status <> 'open' or (s.end_time is not null and now() >= s.end_time) then
    return jsonb_build_object('ok', false, 'code', 'not_open');
  end if;
  if not exists (select 1 from public.candidates where id = p_candidate) then
    return jsonb_build_object('ok', false, 'code', 'bad_candidate');
  end if;

  -- Kunci anti race condition: hanya SATU transaksi yang berhasil mengubah false -> true.
  update public.voters
     set has_voted = true, voted_at = date_trunc('hour', now())
   where house_key = v_house and token_code = v_token and has_voted = false
  returning id into v_id;

  if v_id is null then
    if exists (select 1 from public.voters where house_key = v_house and token_code = v_token) then
      return jsonb_build_object('ok', false, 'code', 'already_voted');
    end if;
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;

  update public.candidates set vote_count = vote_count + 1 where id = p_candidate;
  perform public.publish_house_status(false);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Fungsi admin ----------
create function public.set_election_status(p_status text, p_end_time timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Khusus admin'; end if;
  if p_status = 'open' then
    if (select count(*) from public.candidates) < 2 then raise exception 'Minimal 2 kandidat sebelum voting dibuka'; end if;
    if not exists (select 1 from public.voters) then raise exception 'Belum ada data KK'; end if;
    if p_end_time is not null and p_end_time <= now() then raise exception 'Waktu selesai harus di masa depan'; end if;
    update public.election_settings
       set status = 'open', start_time = coalesce(start_time, now()), end_time = p_end_time where id = 1;
  elsif p_status = 'closed' then
    update public.election_settings set status = 'closed', end_time = now() where id = 1;
    perform public.publish_house_status(true);
  else
    raise exception 'Status tidak dikenal';
  end if;
end $$;

-- Hapus hasil simulasi (kandidat, KK, dan token tetap ada).
create function public.reset_election(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  if not public.is_admin() then raise exception 'Khusus admin'; end if;
  if p_confirm is distinct from 'RESET' then raise exception 'Konfirmasi salah'; end if;
  select status into s from public.election_settings where id = 1 for update;
  if s = 'open' then raise exception 'Tutup voting terlebih dahulu'; end if;
  -- klausa WHERE wajib: Supabase menolak UPDATE tanpa WHERE lewat API
  update public.voters set has_voted = false, voted_at = null, published = false where id is not null;
  update public.house_status set has_voted = false where voter_id is not null;
  update public.candidates set vote_count = 0 where id is not null;
  update public.election_settings set status = 'not_started', start_time = null, end_time = null where id = 1;
end $$;

-- Satu snapshot konsisten untuk dashboard (hanya membaca data publik).
create function public.get_dashboard() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'election', (
      select jsonb_build_object(
        'title', title, 'start_time', start_time, 'end_time', end_time,
        'status', case when status = 'open' and end_time <= now() then 'closed' else status end)
      from public.election_settings where id = 1),
    'candidates', coalesce((select jsonb_agg(to_jsonb(c) order by c.number) from public.candidates c), '[]'::jsonb),
    'houses', coalesce((select jsonb_agg(jsonb_build_object('house_block', h.house_block, 'has_voted', h.has_voted)
                        order by h.house_block) from public.house_status h), '[]'::jsonb)
  );
$$;

-- ---------- Hak akses (GRANT) ----------
-- Supabase memberi hak penuh secara default, jadi cabut dulu lalu berikan seperlunya.
revoke all on public.admins, public.election_settings, public.candidates, public.voters, public.house_status
  from anon, authenticated;

grant select on public.election_settings, public.candidates, public.house_status to anon, authenticated;
grant update (title, reveal_batch) on public.election_settings to authenticated;
grant insert (number, name, photo_url, vision_mission),
      update (number, name, photo_url, vision_mission),
      delete on public.candidates to authenticated;           -- vote_count TIDAK bisa diubah admin
grant select, delete on public.voters to authenticated;
grant insert (house_block, token_code), update (house_block, token_code) on public.voters to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.check_voter(text, text), public.cast_vote(text, text, uuid),
                          public.get_dashboard() to anon, authenticated;
grant execute on function public.is_admin(), public.generate_token(),
                          public.set_election_status(text, timestamptz), public.reset_election(text) to authenticated;

-- ---------- Row Level Security ----------
alter table public.admins            enable row level security;  -- tanpa policy: tertutup total
alter table public.election_settings enable row level security;
alter table public.candidates        enable row level security;
alter table public.voters            enable row level security;
alter table public.house_status      enable row level security;

create policy "publik baca pengaturan" on public.election_settings for select using (true);
create policy "admin ubah pengaturan"  on public.election_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "publik baca kandidat" on public.candidates for select using (true);
create policy "admin tambah kandidat" on public.candidates for insert to authenticated with check (public.is_admin());
create policy "admin ubah kandidat"   on public.candidates for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin hapus kandidat"  on public.candidates for delete to authenticated using (public.is_admin());

create policy "admin kelola pemilih" on public.voters for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "publik baca status rumah" on public.house_status for select using (true);

-- ---------- Realtime ----------
alter publication supabase_realtime add table public.candidates, public.house_status, public.election_settings;
