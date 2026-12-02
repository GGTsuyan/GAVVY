-- Phone notifications: run this AFTER schema.sql, once your site is live on Vercel.
-- 1. Replace the two values below (your Vercel URL and the same WEBHOOK_SECRET you set in Vercel).
-- 2. Paste everything into Supabase → SQL Editor → Run.

create extension if not exists pg_net with schema extensions;

-- Settings live in a private schema that the website API can't see
create schema if not exists private;
create table if not exists private.app_config (key text primary key, value text not null);
revoke all on schema private from anon, authenticated;

insert into private.app_config (key, value) values
  ('notify_url', 'https://YOUR-SITE.vercel.app/api/notify'),
  ('webhook_secret', 'PASTE-YOUR-WEBHOOK_SECRET-HERE')
on conflict (key) do update set value = excluded.value;

create or replace function private.notify_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text := (select value from private.app_config where key = 'notify_url');
  secret text := (select value from private.app_config where key = 'webhook_secret');
begin
  -- New things that can produce a notification
  if tg_op = 'INSERT' and new.kind not in (
    'nudge','letter','jar-note','daily-photo','answer','mood','memory','event','song','bill',
    'checkin','tattoo','snap','doodle','push-test'
  ) then
    return new;
  end if;
  -- Changes that can: letter opened, tattoo design claimed, reply to a Locket photo
  if tg_op = 'UPDATE' and new.kind not in ('letter','tattoo','snap') then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.data is not distinct from old.data then
    return new;
  end if;
  perform net.http_post(
    url := url,
    body := jsonb_build_object('type', tg_op, 'record', to_jsonb(new), 'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', secret)
  );
  return new;
end $$;

drop trigger if exists items_notify on public.items;
create trigger items_notify after insert or update on public.items
  for each row execute function private.notify_item();
