-- Platform Member Digital Zapatocare — Skema PostgreSQL Supabase & Fungsi Atomik

create extension if not exists pgcrypto;

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique check (kode ~ '^ZC-[A-Z0-9]{6}$'),
  nama text not null check (char_length(nama) between 1 and 40),
  status text not null default 'aktif' check (status in ('aktif', 'nonaktif')),
  pin_hash text,                                  -- null = belum membuat PIN
  pin_gagal int not null default 0,
  pin_terkunci_sampai timestamptz,
  qr_versi int not null default 1,
  dibuat_pada timestamptz not null default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id),
  tanggal timestamptz not null default now(),
  harga_jasa int not null check (harga_jasa > 0),
  potongan_rupiah int not null default 0 check (potongan_rupiah >= 0),
  nominal int not null check (nominal >= 0),      -- total bayar = harga_jasa - potongan_rupiah
  metode text not null check (metode in ('cash', 'qris')),
  poin_didapat int not null default 0,
  sisa_poin int not null default 0,               -- berkurang saat dipakai (FIFO)
  tanggal_hangus date not null
);
create index if not exists transactions_member_hangus_tanggal_idx
  on transactions (member_id, tanggal_hangus, tanggal);

create table if not exists kartu_fisik (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id),
  jenis text not null check (jenis in ('emoney_custom', 'tag_lanyard', 'paket')),
  cara text not null check (cara in ('poin', 'tunai')),
  poin_dipakai int not null default 0 check (poin_dipakai >= 0),
  status text not null default 'dipesan' check (status in ('dipesan', 'diserahkan', 'hilang')),
  dicatat_pada timestamptz not null default now()
);

create table if not exists redemptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id),
  transaction_id uuid references transactions(id),
  kartu_id uuid references kartu_fisik(id),
  tanggal timestamptz not null default now(),
  poin int not null check (poin > 0),
  potongan_rupiah int not null,
  constraint redemption_sumber check ((transaction_id is not null) <> (kartu_id is not null))
);

create table if not exists redemption_items (
  redemption_id uuid not null references redemptions(id),
  source_transaction_id uuid not null references transactions(id),
  poin int not null check (poin > 0)
);

create table if not exists settings (
  id int primary key default 1 check (id = 1),
  rupiah_per_poin int not null default 1000,
  nilai_tukar_poin int not null default 50,
  batas_potongan_persen int not null default 50 check (batas_potongan_persen between 0 and 100),
  masa_berlaku_hari int not null default 365,
  batas_pengingat_hari int not null default 60,
  harga_emoney_poin int not null default 250,
  harga_tag_poin int not null default 100,
  harga_paket_poin int not null default 300
);
insert into settings default values on conflict (id) do nothing;

create table if not exists owner_auth (
  id int primary key default 1 check (id = 1),
  pin_hash text not null,
  pin_gagal int not null default 0,
  pin_terkunci_sampai timestamptz
);

-- Row Level Security: tanpa policy publik; hanya diakses via service_role di /api
alter table members enable row level security;
alter table transactions enable row level security;
alter table redemptions enable row level security;
alter table redemption_items enable row level security;
alter table kartu_fisik enable row level security;
alter table settings enable row level security;
alter table owner_auth enable row level security;

-- Izin akses eksplisit untuk role service_role (dipakai oleh API server)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Fungsi Atomik A: catat_transaksi
-- Mengunci baris members dengan FOR UPDATE, menghitung potongan Cash/QRIS,
-- mengurangi sisa_poin secara FIFO, dan mencatat transaksi + penukaran secara atomik.
create or replace function catat_transaksi(
  p_kode text,
  p_harga int,
  p_metode text,
  p_poin_diminta int default 0,
  p_pakai_maks boolean default false
) returns jsonb
language plpgsql
security definer
as $$
declare
  s settings%rowtype;
  m members%rowtype;
  r record;
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_aktif int;
  v_batas int;
  v_pmaks int;
  v_p0 int;
  v_p int;
  v_potongan int;
  v_total int;
  v_baru int;
  v_tx uuid;
  v_red uuid;
  v_sisa int;
  v_ambil int;
begin
  select * into s from settings where id = 1;
  select * into m from members where kode = p_kode for update;
  if not found then
    raise exception 'MEMBER_TIDAK_ADA';
  end if;
  if m.status <> 'aktif' then
    raise exception 'MEMBER_NONAKTIF';
  end if;
  if p_harga <= 0 or p_harga % 500 <> 0 then
    raise exception 'HARGA_TIDAK_VALID';
  end if;
  if p_metode not in ('cash', 'qris') then
    raise exception 'METODE_TIDAK_VALID';
  end if;

  select coalesce(sum(sisa_poin), 0) into v_aktif
  from transactions
  where member_id = m.id and tanggal_hangus >= v_hari;

  v_batas := floor(p_harga * s.batas_potongan_persen / 100.0);
  v_pmaks := least(v_aktif, floor(v_batas::numeric / s.nilai_tukar_poin));
  if p_pakai_maks then
    v_p0 := v_pmaks;
  else
    v_p0 := coalesce(p_poin_diminta, 0);
  end if;
  if v_p0 < 0 then
    raise exception 'POIN_TIDAK_VALID';
  end if;
  if v_p0 > v_pmaks then
    raise exception 'POIN_MELEBIHI_BATAS:%', v_pmaks;
  end if;

  v_p := v_p0;
  if p_metode = 'cash' then
    while v_p > 0 and (p_harga - s.nilai_tukar_poin * v_p) % 1000 <> 0 loop
      v_p := v_p - 1;
    end loop;
  end if;

  v_potongan := s.nilai_tukar_poin * v_p;
  v_total := p_harga - v_potongan;
  v_baru := floor(v_total::numeric / s.rupiah_per_poin);

  insert into transactions (
    member_id, harga_jasa, potongan_rupiah, nominal, metode,
    poin_didapat, sisa_poin, tanggal_hangus
  )
  values (
    m.id, p_harga, v_potongan, v_total, p_metode,
    v_baru, v_baru, v_hari + s.masa_berlaku_hari
  )
  returning id into v_tx;

  if v_p > 0 then
    insert into redemptions (member_id, transaction_id, poin, potongan_rupiah)
    values (m.id, v_tx, v_p, v_potongan)
    returning id into v_red;

    v_sisa := v_p;
    for r in
      select id, sisa_poin
      from transactions
      where member_id = m.id and id <> v_tx and sisa_poin > 0 and tanggal_hangus >= v_hari
      order by tanggal asc, id asc
      for update
    loop
      exit when v_sisa = 0;
      v_ambil := least(r.sisa_poin, v_sisa);
      update transactions set sisa_poin = sisa_poin - v_ambil where id = r.id;
      insert into redemption_items (redemption_id, source_transaction_id, poin)
      values (v_red, r.id, v_ambil);
      v_sisa := v_sisa - v_ambil;
    end loop;
    if v_sisa > 0 then
      raise exception 'POIN_TIDAK_CUKUP';
    end if;
  end if;

  return jsonb_build_object(
    'transaksi_id', v_tx,
    'harga_jasa', p_harga,
    'metode', p_metode,
    'poin_dipakai', v_p,
    'potongan', v_potongan,
    'total_bayar', v_total,
    'poin_didapat', v_baru,
    'poin_setelah', v_aktif - v_p + v_baru,
    'disesuaikan', v_p <> v_p0
  );
end $$;

-- Fungsi Atomik B: terbitkan_kartu
-- Mencatat penerbitan kartu fisik (poin atau tunai) dengan kunci baris dan FIFO.
create or replace function terbitkan_kartu(
  p_kode text,
  p_jenis text,
  p_cara text
) returns jsonb
language plpgsql
security definer
as $$
declare
  s settings%rowtype;
  m members%rowtype;
  r record;
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_harga int;
  v_aktif int;
  v_kartu uuid;
  v_red uuid;
  v_sisa int;
  v_ambil int;
begin
  select * into s from settings where id = 1;
  select * into m from members where kode = p_kode for update;
  if not found then
    raise exception 'MEMBER_TIDAK_ADA';
  end if;
  if m.status <> 'aktif' then
    raise exception 'MEMBER_NONAKTIF';
  end if;
  if p_jenis not in ('emoney_custom', 'tag_lanyard', 'paket')
     or p_cara not in ('poin', 'tunai') then
    raise exception 'INPUT_TIDAK_VALID';
  end if;

  v_harga := case p_jenis
    when 'emoney_custom' then s.harga_emoney_poin
    when 'tag_lanyard' then s.harga_tag_poin
    else s.harga_paket_poin
  end;

  select coalesce(sum(sisa_poin), 0) into v_aktif
  from transactions
  where member_id = m.id and tanggal_hangus >= v_hari;

  if p_cara = 'poin' and v_aktif < v_harga then
    raise exception 'POIN_TIDAK_CUKUP';
  end if;

  insert into kartu_fisik (member_id, jenis, cara, poin_dipakai)
  values (m.id, p_jenis, p_cara, case when p_cara = 'poin' then v_harga else 0 end)
  returning id into v_kartu;

  if p_cara = 'poin' then
    insert into redemptions (member_id, kartu_id, poin, potongan_rupiah)
    values (m.id, v_kartu, v_harga, 0)
    returning id into v_red;

    v_sisa := v_harga;
    for r in
      select id, sisa_poin
      from transactions
      where member_id = m.id and sisa_poin > 0 and tanggal_hangus >= v_hari
      order by tanggal asc, id asc
      for update
    loop
      exit when v_sisa = 0;
      v_ambil := least(r.sisa_poin, v_sisa);
      update transactions set sisa_poin = sisa_poin - v_ambil where id = r.id;
      insert into redemption_items (redemption_id, source_transaction_id, poin)
      values (v_red, r.id, v_ambil);
      v_sisa := v_sisa - v_ambil;
    end loop;
    if v_sisa > 0 then
      raise exception 'POIN_TIDAK_CUKUP';
    end if;
  end if;

  return jsonb_build_object(
    'kartu_id', v_kartu,
    'jenis', p_jenis,
    'cara', p_cara,
    'poin_dipakai', case when p_cara = 'poin' then v_harga else 0 end,
    'poin_setelah', v_aktif - case when p_cara = 'poin' then v_harga else 0 end,
    'status', 'dipesan'
  );
end $$;

grant execute on function catat_transaksi(text, int, text, int, boolean) to service_role;
grant execute on function terbitkan_kartu(text, text, text) to service_role;
