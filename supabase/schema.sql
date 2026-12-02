-- ============================================================
-- GAVVY database — run this once in Supabase → SQL Editor.
-- Safe to re-run.
--
-- Design: one flexible `items` table holds everything (memories,
-- events, notes, lists, trips, period logs, moods, answers…),
-- distinguished by `kind`. Only signed-in users (= the two of you,
-- via the shared PIN account) can read or write anything.
-- ============================================================

create table if not exists public.items (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,
  data        jsonb not null default '{}'::jsonb,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists items_kind_idx on public.items (kind);
create index if not exists items_created_at_idx on public.items (created_at desc);

-- keep updated_at fresh
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists items_touch on public.items;
create trigger items_touch before update on public.items
  for each row execute function public.touch_updated_at();

-- ---------- Row Level Security: signed-in users only ----------
alter table public.items enable row level security;

drop policy if exists "couple can read"   on public.items;
drop policy if exists "couple can insert" on public.items;
drop policy if exists "couple can update" on public.items;
drop policy if exists "couple can delete" on public.items;

create policy "couple can read"   on public.items for select to authenticated using (true);
create policy "couple can insert" on public.items for insert to authenticated with check (true);
create policy "couple can update" on public.items for update to authenticated using (true) with check (true);
create policy "couple can delete" on public.items for delete to authenticated using (true);

revoke all on public.items from anon;

-- ---------- Realtime (live sync between your two phones) ----------
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null;
end $$;

-- ---------- Private photo storage ----------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists "couple photos read"   on storage.objects;
drop policy if exists "couple photos write"  on storage.objects;
drop policy if exists "couple photos delete" on storage.objects;

create policy "couple photos read"   on storage.objects for select to authenticated using (bucket_id = 'photos');
create policy "couple photos write"  on storage.objects for insert to authenticated with check (bucket_id = 'photos');
create policy "couple photos delete" on storage.objects for delete to authenticated using (bucket_id = 'photos');
