-- 4.7 Verdeckter Draft: Lücken, die duel_regression.sql nicht abdeckt.
-- Juror im verdeckten Raum, Host-Trick über Status/Runde, Realtime-Anstoss, Aussenstehende, Pass & Play.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
\set u1 'reset role; select set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-000000000001'',false); set role authenticated;'
\set u2 'reset role; select set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-000000000002'',false); set role authenticated;'
\set u3 'reset role; select set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-000000000003'',false); set role authenticated;'
\set u5 'reset role; select set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-000000000005'',false); set role authenticated;'
\o /dev/null
:u1
\o

-- ===== Raum H: 2 Geräte, verdeckt, mit Juror =====
:u1
select 'H01 create', tst.x($$insert into tst.v select 'H', room_id::text from mb_create_room('Ana','auto','two',true)$$);
select 'H02 code', tst.x($$insert into tst.v select 'Hcode', code from mb_rooms where id=tst.r('H')$$);
:u2
select 'H03 join p2', tst.q($$(select player_slot from mb_join_room((select v from tst.v where k='Hcode'),'Ben','player'))$$);
select 'H04 sp p2', tst.x($$select mb_set_spotify_ready_for_slot(tst.r('H'),2,true,'b',5)$$);
:u3
select 'H05 juror', tst.q($$(select role from mb_join_room((select v from tst.v where k='Hcode'),'Jo','juror'))$$);
:u1
select 'H06 sp p1', tst.x($$select mb_set_spotify_ready_for_slot(tst.r('H'),1,true,'a',5)$$);
select 'H07 draft', tst.x($$update mb_rooms set status='draft' where id=tst.r('H')$$);
select 'H08 p1 picks r1-3', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) select tst.r('H'),auth.uid(),1,r,'h1'||r,'A' from generate_series(1,3) r$$);
:u2
select 'H09 p2 picks r1-2', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) select tst.r('H'),auth.uid(),2,r,'h2'||r,'B' from generate_series(1,2) r$$);
select 'H10 p2 sees (own only)', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('H'))$$);

-- Juror sieht im verdeckten Draft nichts, bekommt aber die Belegung ohne Namen
:u3
select 'H11 juror sees', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('H'))$$);
select 'H12 juror board', tst.q($$(select count(*) from mb_draft_board(tst.r('H')))$$);
select 'H13 juror taken', tst.q($$mb_draft_artist_taken(tst.r('H'),'h11')$$);

-- Aussenstehender: nichts lesen, keine Belegung, keine Prüfung
:u5
select 'H14 outsider sees', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('H'))$$);
select 'H15 outsider board', tst.q($$(select count(*) from mb_draft_board(tst.r('H')))$$);
select 'H16 outsider taken', tst.q($$mb_draft_artist_taken(tst.r('H'),'h11')$$);

-- Host-Trick: Status auf battle stellen bzw. Runde vorstellen deckt nichts auf
:u1
select 'H17 host status battle', tst.x($$update mb_rooms set status='battle' where id=tst.r('H')$$);
select 'H18 host sees after status trick', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('H'))$$);
select 'H19 host sets round', tst.x($$update mb_rooms set current_round=5 where id=tst.r('H')$$);
select 'H20 host sees after round trick', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('H'))$$);
select 'H21 host status back', tst.x($$update mb_rooms set status='draft' where id=tst.r('H')$$);
select 'H22 host taken (opponent artist)', tst.q($$mb_draft_artist_taken(tst.r('H'),'h21')$$);
select 'H23 host taken (free artist)', tst.q($$mb_draft_artist_taken(tst.r('H'),'frei')$$);

-- Realtime: ein verdeckter Pick meldet sich über mb_rooms.updated_at
select 'H24 reset updated_at', tst.x($$update mb_rooms set updated_at='2000-01-01' where id=tst.r('H')$$);
:u2
select 'H25 p2 pick r3', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) values(tst.r('H'),auth.uid(),2,3,'h23','B')$$);
:u1
select 'H26 room touched', tst.q($$(select updated_at > '2001-01-01' from mb_rooms where id=tst.r('H'))$$);

-- Draft fertig, Battle läuft: pro Runde aufdecken gilt auch für den Juror
select 'H27 p1 picks r4-5', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) select tst.r('H'),auth.uid(),1,r,'h1'||r,'A' from generate_series(4,5) r$$);
:u2
select 'H28 p2 picks r4-5', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) select tst.r('H'),auth.uid(),2,r,'h2'||r,'B' from generate_series(4,5) r$$);
:u3
select 'H29 juror sees (draft done, round 0)', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('H'))$$);
:u1
select 'H30 battle', tst.x($$select mb_start_battle(tst.r('H'),(select jsonb_agg(jsonb_build_object('theme','t'||i,'category','c')) from generate_series(1,5) i))$$);
:u3
select 'H31 juror sees round 1', tst.q($$(select string_agg(round_number||':'||player_slot, ',' order by round_number,player_slot) from mb_draft_picks where room_id=tst.r('H'))$$);

-- ===== Raum HO: offener Raum – kein Realtime-Anstoss nötig =====
:u1
select 'HO01 create', tst.x($$insert into tst.v select 'HO', room_id::text from mb_create_room('Ana','auto','two')$$);
select 'HO02 hidden default', tst.q($$(select draft_hidden from mb_rooms where id=tst.r('HO'))$$);
select 'HO03 draft', tst.x($$update mb_rooms set status='draft', updated_at='2000-01-01' where id=tst.r('HO')$$);
select 'HO04 pick', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) values(tst.r('HO'),auth.uid(),1,1,'o11','A')$$);
select 'HO05 room untouched', tst.q($$(select updated_at < '2001-01-01' from mb_rooms where id=tst.r('HO'))$$);

-- ===== Raum HP: Pass & Play, verdeckt – ein Konto für beide Plätze, verdeckt nur der Bildschirm =====
:u1
select 'HP01 create', tst.x($$insert into tst.v select 'HP', room_id::text from mb_create_room('Ana','auto','single',true)$$);
select 'HP02 local p2', tst.q($$(select player_slot from mb_add_local_player2(tst.r('HP'),'Ben'))$$);
select 'HP03 draft', tst.x($$update mb_rooms set status='draft' where id=tst.r('HP')$$);
select 'HP04 picks', tst.x($$insert into mb_draft_picks(room_id,player_user_id,player_slot,round_number,spotify_artist_id,artist_name) values(tst.r('HP'),auth.uid(),1,1,'p11','A'),(tst.r('HP'),auth.uid(),2,1,'p21','B')$$);
select 'HP05 same account sees both', tst.q($$(select count(*) from mb_draft_picks where room_id=tst.r('HP'))$$);
