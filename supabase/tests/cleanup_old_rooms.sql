-- S.3: Räume ohne Änderung seit 5 Tagen werden beim Erstellen eines neuen Raums gelöscht (samt Mitgliedern).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
\set u1 'reset role; select set_config(''request.jwt.claim.sub'',''00000000-0000-0000-0000-000000000001'',false); set role authenticated;'
:u1
select 'C01 old', tst.x($$insert into tst.v select 'old', room_id::text from mb_create_room('Ana','auto','single',false)$$);
select 'C02 young', tst.x($$insert into tst.v select 'young', room_id::text from mb_create_room('Ana','auto','single',false)$$);
reset role;
update mb_rooms set created_at = now() - interval '9 days', updated_at = now() - interval '6 days' where id = tst.r('old');
update mb_rooms set created_at = now() - interval '9 days', updated_at = now() - interval '4 days', rematch_room_id = tst.r('old') where id = tst.r('young');
select 'C03 before', (select count(*) from mb_members where room_id = tst.r('old'));
:u1
select 'C04 client call', tst.x($$select mb_cleanup_old_rooms()$$);
select 'C05 new room', tst.x($$insert into tst.v select 'new', room_id::text from mb_create_room('Ana','auto','single',false)$$);
reset role;
select 'C06 old room', (select count(*) from mb_rooms where id = tst.r('old'));
select 'C07 old members', (select count(*) from mb_members where room_id = tst.r('old'));
select 'C08 young room', (select count(*) from mb_rooms where id = tst.r('young'));
select 'C09 rematch link', coalesce((select rematch_room_id::text from mb_rooms where id = tst.r('young')), 'null');
select 'C10 new room', (select count(*) from mb_rooms where id = tst.r('new'));
