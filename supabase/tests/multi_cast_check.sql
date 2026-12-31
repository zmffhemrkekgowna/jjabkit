-- 0024 검사: 로컬 시험 DB에서만 실행하세요(끝에서 전부 롤백해요). 하나라도 틀리면 오류로 멈춰요.
begin;
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','a@x'),('22222222-2222-2222-2222-222222222222','u@x');
insert into public.admins values ('11111111-1111-1111-1111-111111111111');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
create function pg_temp.names(p_sess uuid, p_role text) returns text language sql as $$
  select string_agg(coalesce(m.name,'미정'), ',' order by c.slot) from public.session_cast c join public.roles r on r.id=c.role_id left join public.cast_members m on m.id=c.cast_member_id where c.session_id=p_sess and r.name=p_role $$;
do $$
declare v jsonb; sh uuid; s1 uuid; s2 uuid; ra uuid; rh uuid; a uuid; b uuid; c uuid; n text; lg uuid; bun jsonb;
begin
  -- 엑셀 등록: 같은 배역 반복 + 일반 회차
  v := public.import_schedule('f','h',2,0,'[]',false,'', '[{"key":"k","title":"시험극","mode":"new","start":"2027-01-01","end":"2027-01-31","venue":"v","sessions":[
    {"date":"2027-01-14","time":"20:00","cast":[{"role":"아문","actor":"가"},{"role":"아문","actor":"나"},{"role":"아문","actor":"다"},{"role":"아문","actor":"나"}]},
    {"date":"2027-01-16","time":"15:00","cast":[{"role":"하트","actor":"라"},{"role":"아문","actor":"가"}]}]}]'::jsonb);
  select id into sh from public.shows where title='시험극';
  select id into s1 from public.sessions where show_id=sh and starts_on='2027-01-14'; select id into s2 from public.sessions where show_id=sh and starts_on='2027-01-16';
  select id into ra from public.roles where show_id=sh and name='아문'; select id into rh from public.roles where show_id=sh and name='하트';
  select id into a from public.cast_members where role_id=ra and name='가'; select id into b from public.cast_members where role_id=ra and name='나'; select id into c from public.cast_members where role_id=ra and name='다';
  assert pg_temp.names(s1,'아문')='가,나,다', '엑셀 여러 명'; assert pg_temp.names(s2,'아문')='가', '엑셀 1명';
  -- 다시 붙여넣기: 갱신 끔 → 그대로 / 같은 내용 → 변경 0 / 순서·명단 바뀜 → 배역 단위 1건, 다른 배역은 그대로
  v := public.import_schedule('f','h',1,0,'[]',false,'',jsonb_build_array(jsonb_build_object('mode','existing','show_id',sh,'title','시험극','sessions','[{"date":"2027-01-14","time":"20:00","cast":[{"role":"아문","actor":"가"}]}]'::jsonb)));
  assert pg_temp.names(s1,'아문')='가,나,다' and (v->>'updated_casts')='0', '갱신 끔';
  v := public.import_schedule('f','h',1,0,'[]',true,'',jsonb_build_array(jsonb_build_object('mode','existing','show_id',sh,'title','시험극','sessions','[{"date":"2027-01-14","time":"20:00","cast":[{"role":"아문","actor":"가"},{"role":"아문","actor":"나"},{"role":"아문","actor":"다"}]}]'::jsonb)));
  assert (v->>'updated_casts')='0', '같은 내용';
  v := public.import_schedule('f','h',1,0,'[]',true,'',jsonb_build_array(jsonb_build_object('mode','existing','show_id',sh,'title','시험극','sessions','[{"date":"2027-01-16","time":"15:00","cast":[{"role":"아문","actor":"다"},{"role":"아문","actor":"가"}]}]'::jsonb)));
  assert pg_temp.names(s2,'아문')='다,가' and pg_temp.names(s2,'하트')='라' and (v->>'updated_casts')='1', '갱신 켬';
  -- 회차 저장: 예전 모양과 배열, 미정, 빈 배열
  perform public.save_session(s2,sh,'2027-01-16','15:00',false,false,jsonb_build_object(ra,a,rh,''));
  assert pg_temp.names(s2,'아문')='가' and pg_temp.names(s2,'하트')='미정', '예전 모양 저장';
  perform public.save_session(s2,sh,'2027-01-16','15:00',false,false,jsonb_build_object(ra,jsonb_build_array(b,a),rh,'[]'::jsonb));
  assert pg_temp.names(s2,'아문')='나,가' and pg_temp.names(s2,'하트') is null, '배열 저장';
  begin perform public.save_session(s2,sh,'2027-01-16','15:00',false,false,jsonb_build_object(ra,jsonb_build_array(a,a))); assert false,'중복 배우가 막히지 않음'; exception when unique_violation then null; end;
  perform public.bulk_update_sessions(sh,jsonb_build_array(jsonb_build_object('id',s2,'date','2027-01-16','time','15:00','cast',jsonb_build_object(ra,jsonb_build_array(c,b,a)))));
  assert pg_temp.names(s2,'아문')='다,나,가', '일괄 수정';
  -- 회차 삭제 → 되살리기
  perform public.delete_sessions(sh,array[s2]);
  perform public.restore_sessions(sh,jsonb_build_array(jsonb_build_object('id',s2,'date','2027-01-16','time','15:00','cast',jsonb_build_object(ra,jsonb_build_array(c,b,a),rh,''))));
  assert pg_temp.names(s2,'아문')='다,나,가', '회차 되살리기';
  -- 이름 변경 합치기: 같은 회차에 둘 다 있을 때 한 줄로, 되돌리면 복구
  v := public.rename_actor('나','가'); lg := (v->>'log_id')::uuid;
  assert pg_temp.names(s1,'아문')='가,다' and pg_temp.names(s2,'아문')='다,가', '이름 합치기 '||pg_temp.names(s1,'아문');
  perform public.undo_actor_rename(lg);
  assert pg_temp.names(s1,'아문')='가,나,다' and pg_temp.names(s2,'아문')='다,나,가', '이름 되돌리기';
  -- 캐스팅 변경: 변경 전 배우가 다르면 여러 건, 같으면 막힘
  insert into public.cast_changes(session_id,role_id,from_member_id,from_name,to_member_id,to_name) values (s1,ra,a,'가',c,'다'),(s1,ra,b,'나',c,'다');
  begin insert into public.cast_changes(session_id,role_id,from_name,to_member_id,to_name) values (s1,ra,'가',c,'다'); assert false,'같은 변경이 막히지 않음'; exception when unique_violation then null; end;
  -- 공연 삭제 → 되살리기, 예전 원본(slot 없음)
  bun := public.delete_show_bundle(sh); perform public.restore_show_bundle(bun);
  assert pg_temp.names(s1,'아문')='가,나,다', '공연 되살리기';
  perform public.delete_show_bundle(sh);
  perform public.restore_show_bundle(jsonb_set(bun,'{session_cast}',(select jsonb_agg(x-'slot') from jsonb_array_elements(bun->'session_cast') x where x->>'slot'='0')));
  assert pg_temp.names(s1,'아문')='가', '예전 원본 되살리기';
  -- 백업 복구: 글자·배열
  perform public.import_shows('{"shows":[{"title":"백업극","roles":[{"name":"아문","actors":["가","나"]},{"name":"하트","actors":["라"]}],"sessions":[{"date":"2027-02-01","time":"20:00","cast":{"아문":["나","가"],"하트":""}},{"date":"2027-02-02","time":"20:00","cast":{"아문":"가","하트":"라"}}]}]}');
  assert pg_temp.names((select s.id from public.sessions s join public.shows w on w.id=s.show_id where w.title='백업극' and starts_on='2027-02-01'),'아문')='나,가', '백업 복구';
  -- 배우를 지우면 그 줄만 미정(null)
  delete from public.cast_members m using public.roles r, public.shows w where r.id=m.role_id and w.id=r.show_id and w.title='백업극' and m.name='나';
  assert pg_temp.names((select s.id from public.sessions s join public.shows w on w.id=s.show_id where w.title='백업극' and starts_on='2027-02-01'),'아문')='미정,가', '배우 삭제';
  raise notice '0024 기능 검사 모두 통과';
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',true);
do $$ begin
  begin perform public.save_session(null,gen_random_uuid(),'2027-01-01','10:00',false,false,'{}'); assert false,'일반 사용자 저장이 막히지 않음'; exception when insufficient_privilege then null; end;
  update public.session_cast set slot=5; assert not found, '일반 사용자 수정이 막히지 않음';
  raise notice '0024 권한 검사 통과';
end $$;
rollback;
