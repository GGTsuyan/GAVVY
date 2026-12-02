-- Update for phone notifications (Dec 2026). Run once in Supabase → SQL Editor.
-- Only needed if you set up notifications before this date. It does not touch
-- your saved site URL or secret, so paste it as-is.
--
-- Adds notifications that the app already supports but the database never sent:
-- Locket photos, Locket replies, doodles, tattoo designs and claims, check-ins
-- (home safe / on my way).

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
