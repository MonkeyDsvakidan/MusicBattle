-- S.3 (Spotify-Bedingungen ab 7.1.2027): Spotify-Inhalte (Songs, Künstler, Cover) nicht unbegrenzt speichern;
-- nach dem Trennen eines Kontos Daten innerhalb von 5 Tagen löschen (Entscheid Aladin 14.12.2026: 5 Tage).
-- Räume, die seit 5 Tagen nicht mehr geändert wurden, werden samt Mitgliedern, Picks, Runden, Songs,
-- Scorecards und Stimmen gelöscht (on delete cascade). Ausgelöst beim Erstellen eines neuen Raums
-- (kein pg_cron nötig); rematch_room_id alter Räume wird per «on delete set null» geleert.
create or replace function public.mb_cleanup_old_rooms()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.mb_rooms where greatest(created_at, updated_at) < now() - interval '5 days';
  return null;
end $$;

revoke all on function public.mb_cleanup_old_rooms() from public, anon, authenticated;

drop trigger if exists mb_rooms_cleanup_old on public.mb_rooms;
create trigger mb_rooms_cleanup_old
  after insert on public.mb_rooms
  for each statement execute function public.mb_cleanup_old_rooms();
