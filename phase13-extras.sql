-- PSORI CURE · Phase 13 · Skin Diary, Spin the Wheel, review photos
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to run again.
create table if not exists public.skin_diary (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  entry_date date not null,
  itch smallint not null check (itch between 0 and 10),
  dryness smallint not null check (dryness between 0 and 10),
  redness smallint not null check (redness between 0 and 10),
  note text,
  created_at timestamptz not null default now(),
  unique (customer_id, entry_date)
);
alter table public.skin_diary enable row level security;

create table if not exists public.spin_log (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  prize text not null,
  coupon_code text,
  created_at timestamptz not null default now()
);
create index if not exists spin_log_customer_idx on public.spin_log (customer_id, created_at desc);
alter table public.spin_log enable row level security;

alter table public.reviews add column if not exists photos jsonb not null default '[]'::jsonb;

-- Spin the Wheel is OFF until you switch it on (see the second query in the instructions).
insert into public.settings (key, value) select 'spin_config', '{"enabled":false}' where not exists (select 1 from public.settings where key = 'spin_config');
