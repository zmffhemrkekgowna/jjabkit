-- 0020: 공연별 '일정 수정일'(schedule_updated_at) 자동 기록
--   * 공연 목록의 UPDATE 배지와 관리자 목록의 '일정 수정' 날짜에 써요.
--   * shows 표에 칸 1개를 더하고, 회차(sessions)·회차별 캐스팅(session_cast)이 바뀌면 그 공연의 칸에 지금 시각을 적는 장치(트리거)를 달아요.
--   * 기존 표·데이터는 지우거나 바꾸지 않아요. 이미 있는 공연은 과거 수정일을 알 수 없어서 비워 둬요(다음에 회차를 고치면 그때부터 기록돼요).
--   * 바뀐 것으로 치는 경우: 회차 추가·삭제, 회차 날짜·시간·커튼콜 변경, 캐스팅 추가·삭제·배우 변경.
--     값이 그대로인 '같은 값 다시 저장'은 치지 않아요. 타임세일 칸(is_time_sale)은 화면에서 안 쓰므로 치지 않아요.
--   * 엑셀 일괄 등록처럼 한 번에 많은 회차가 들어가도 공연마다 한 번만 적도록 '문장 단위' 트리거를 써요.
--   * 0001~0019를 먼저 실행한 뒤 SQL Editor에서 실행하세요. 여러 번 실행해도 안전해요.
--
-- 되돌리기(필요하면):
--   drop trigger if exists sessions_sched_ins on public.sessions;
--   drop trigger if exists sessions_sched_upd on public.sessions;
--   drop trigger if exists sessions_sched_del on public.sessions;
--   drop trigger if exists session_cast_sched_ins on public.session_cast;
--   drop trigger if exists session_cast_sched_upd on public.session_cast;
--   drop trigger if exists session_cast_sched_del on public.session_cast;
--   drop function if exists public.sched_touch_sessions();
--   drop function if exists public.sched_touch_session_cast();
--   alter table public.shows drop column if exists schedule_updated_at;

alter table public.shows add column if not exists schedule_updated_at timestamptz;

-- 회차 표가 바뀌었을 때
create or replace function public.sched_touch_sessions() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.shows set schedule_updated_at = now()
     where id in (select distinct show_id from new_rows);
  elsif tg_op = 'DELETE' then
    update public.shows set schedule_updated_at = now()
     where id in (select distinct show_id from old_rows);
  else
    update public.shows set schedule_updated_at = now()
     where id in (
       select n.show_id from new_rows n join old_rows o on o.id = n.id
        where (o.show_id, o.starts_on, o.starts_at, o.is_curtain_call) is distinct from (n.show_id, n.starts_on, n.starts_at, n.is_curtain_call)
       union
       select o.show_id from new_rows n join old_rows o on o.id = n.id
        where o.show_id is distinct from n.show_id
     );
  end if;
  return null;
end $$;

-- 회차별 캐스팅 표가 바뀌었을 때 (회차를 거쳐 공연을 찾아요. 회차까지 함께 지워지는 경우는 위 회차 트리거가 적어요.)
create or replace function public.sched_touch_session_cast() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.shows set schedule_updated_at = now()
     where id in (select distinct s.show_id from new_rows r join public.sessions s on s.id = r.session_id);
  elsif tg_op = 'DELETE' then
    update public.shows set schedule_updated_at = now()
     where id in (select distinct s.show_id from old_rows r join public.sessions s on s.id = r.session_id);
  else
    update public.shows set schedule_updated_at = now()
     where id in (
       select distinct s.show_id
         from new_rows n
         join old_rows o on o.session_id = n.session_id and o.role_id = n.role_id
         join public.sessions s on s.id = n.session_id
        where o.cast_member_id is distinct from n.cast_member_id
     );
  end if;
  return null;
end $$;

-- 전이 표(new_rows/old_rows)를 쓰는 트리거는 동작(추가·수정·삭제)마다 따로 만들어야 해요.
drop trigger if exists sessions_sched_ins on public.sessions;
drop trigger if exists sessions_sched_upd on public.sessions;
drop trigger if exists sessions_sched_del on public.sessions;
create trigger sessions_sched_ins after insert on public.sessions
  referencing new table as new_rows for each statement execute function public.sched_touch_sessions();
create trigger sessions_sched_upd after update on public.sessions
  referencing old table as old_rows new table as new_rows for each statement execute function public.sched_touch_sessions();
create trigger sessions_sched_del after delete on public.sessions
  referencing old table as old_rows for each statement execute function public.sched_touch_sessions();

drop trigger if exists session_cast_sched_ins on public.session_cast;
drop trigger if exists session_cast_sched_upd on public.session_cast;
drop trigger if exists session_cast_sched_del on public.session_cast;
create trigger session_cast_sched_ins after insert on public.session_cast
  referencing new table as new_rows for each statement execute function public.sched_touch_session_cast();
create trigger session_cast_sched_upd after update on public.session_cast
  referencing old table as old_rows new table as new_rows for each statement execute function public.sched_touch_session_cast();
create trigger session_cast_sched_del after delete on public.session_cast
  referencing old table as old_rows for each statement execute function public.sched_touch_session_cast();
