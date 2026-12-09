-- Q.4b Musik-Quiz aus der Datenbank entfernen (OK Aladin 09.12.2026: «ja lösch alles vom quiz in der datenbank»).
-- Das Frontend nutzt das Quiz seit Q.4 nicht mehr. Gelöscht werden: alle Quiz-Räume (mit ihren Mitgliedern,
-- Fragen, Antworten … über ON DELETE CASCADE), die Tabellen mb_quiz_*, die Quiz-RPCs, die Quiz-Spalten und die
-- Rolle «quizzer». mb_rooms.game bleibt (nur noch 'battle'), weil mb_start_draft/mb_rematch die Spalte prüfen.
-- Die deployten Edge Functions mb-quiz-start/mb-quiz-reveal löscht Aladin im Supabase-Dashboard.

begin;

-- 1) Quiz-Räume und übrige Quizzer löschen (Kaskade räumt mb_members, mb_quiz_* usw.)
delete from public.mb_rooms where game = 'quiz';
delete from public.mb_members where role = 'quizzer';

-- 2) Quiz-RPCs
drop function if exists public.mb_create_quiz_room(text, text, integer);
drop function if exists public.mb_quiz_set_pool(uuid, uuid, jsonb);
drop function if exists public.mb_quiz_set_artists(uuid, uuid, jsonb);
drop function if exists public.mb_quiz_store_game(uuid, integer, jsonb);
drop function if exists public.mb_quiz_store_reveal(uuid, jsonb);
drop function if exists public.mb_quiz_open_next(uuid);
drop function if exists public.mb_quiz_host_play(uuid);
drop function if exists public.mb_quiz_answer(uuid, uuid, jsonb);

-- 3) Quiz-Tabellen (verlassen dabei auch die Realtime-Publication)
drop table if exists public.mb_quiz_answers;
drop table if exists public.mb_quiz_sitouts;
drop table if exists public.mb_quiz_solutions;
drop table if exists public.mb_quiz_questions;
drop table if exists public.mb_quiz_pool;
drop table if exists public.mb_quiz_artists;

-- 4) Quiz-Spalten und -Regeln an mb_rooms / mb_members
alter table public.mb_rooms drop constraint if exists mb_rooms_quiz_fields;
alter table public.mb_rooms
  drop column if exists quiz_kind,
  drop column if exists quiz_length,
  drop column if exists quiz_game_no,
  drop column if exists quiz_question_no;
alter table public.mb_rooms drop constraint mb_rooms_game_check;
alter table public.mb_rooms add constraint mb_rooms_game_check check (game = 'battle');
alter table public.mb_rooms drop constraint mb_rooms_status_check;
alter table public.mb_rooms add constraint mb_rooms_status_check
  check (status = any (array['lobby','draft','battle','tiebreak','sudden_draft','finished','closed']));

alter table public.mb_members drop column if exists quiz_track_count;
alter table public.mb_members drop constraint mb_members_role_check;
alter table public.mb_members add constraint mb_members_role_check check (role = any (array['player','juror']));
alter table public.mb_members drop constraint mb_members_check;
alter table public.mb_members add constraint mb_members_check
  check ((role = 'player' and player_slot is not null) or (role = 'juror' and player_slot is null));

-- 5) mb_join_room ohne Quiz-Zweig (sonst unverändert wie live, Stand mb_group_mode)
create or replace function public.mb_join_room(p_room_code text, p_display_name text, p_role text)
returns table(room_id uuid, member_id uuid, role text, player_slot integer)
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
declare
  v_uid uuid:=auth.uid();
  v_room_id uuid;
  v_member_id uuid;
  v_slot integer;
  v_device_mode text;
  v_game_mode text;
  v_status text;
begin
  if v_uid is null then raise exception 'authentication required'; end if;
  if char_length(trim(p_display_name)) not between 1 and 40 then raise exception 'invalid display name'; end if;
  if p_role not in ('player','juror') then raise exception 'invalid role'; end if;

  select r.id,r.device_mode,r.game_mode,r.status into v_room_id,v_device_mode,v_game_mode,v_status
  from public.mb_rooms r
  where upper(r.code)=upper(trim(p_room_code)) and r.status<>'closed';

  if v_room_id is null then raise exception 'room not found'; end if;

  if exists(select 1 from public.mb_members m where m.room_id=v_room_id and m.user_id=v_uid) then
    return query
      select m.room_id,m.id,m.role,m.player_slot
      from public.mb_members m
      where m.room_id=v_room_id and m.user_id=v_uid
      limit 1;
    return;
  end if;

  if p_role='player' and v_game_mode='group' then
    select r.status into v_status from public.mb_rooms r where r.id=v_room_id for update;
    if v_status<>'lobby' then raise exception 'already started'; end if;
    select min(s) into v_slot from generate_series(1,6) s
    where not exists(select 1 from public.mb_members m where m.room_id=v_room_id and m.player_slot=s);
    if v_slot is null then raise exception 'group full'; end if;
  elsif p_role='player' then
    if v_device_mode <> 'two' then
      raise exception 'this room uses one-device pass & play';
    end if;
    if not exists(select 1 from public.mb_members m where m.room_id=v_room_id and m.role='player' and m.player_slot=1) then
      v_slot:=1;
    elsif not exists(select 1 from public.mb_members m where m.room_id=v_room_id and m.role='player' and m.player_slot=2) then
      v_slot:=2;
    else
      raise exception 'player slots full';
    end if;
  else
    v_slot:=null;
  end if;

  insert into public.mb_members(room_id,user_id,display_name,role,player_slot)
  values(v_room_id,v_uid,trim(p_display_name),p_role,v_slot)
  returning id into v_member_id;

  return query select v_room_id,v_member_id,p_role,v_slot;
end;
$$;
revoke execute on function public.mb_join_room(text,text,text) from public, anon;
grant execute on function public.mb_join_room(text,text,text) to authenticated;

commit;
