-- 0021: 캐스팅 변경 관리 (표 1개 + 일정 수정일 트리거)
--   * 관리자가 '회차 × 배역'마다 바뀐 배우를 등록하는 표예요. 원래 캐스팅(session_cast)은 절대 바꾸지 않아요.
--     사용자 화면은 읽을 때 이 표를 위에 덧씌워서 바뀐 배우를 보여 줘요. 이 줄을 지우면 원래 캐스팅이 그대로 다시 보여요.
--   * 한 회차·한 배역에 변경은 하나만(같은 날 여러 회차·여러 배역은 각각 한 줄).
--   * 변경 전·후 배우 이름은 글자로도 따로 남겨요(나중에 배우 이름을 바꾸거나 지워도 기록이 남아요).
--     변경 후 배우 id(to_member_id)는 그 배역의 배우 중 하나예요. 그 배우가 지워지면 id만 비고(null) 화면 덧씌우기는 멈춰요.
--   * 회차나 배역이 지워지면 그 변경도 같이 지워져요.
--   * 바뀌면 공연의 '일정 수정일'(0020 schedule_updated_at)도 지금 시각으로 적어요(UPDATE 배지).
--   * 공개 화면은 읽기만, 관리자만 등록·수정·삭제할 수 있어요.
--   * 0001~0020을 먼저 실행한 뒤 SQL Editor에서 실행하세요. 여러 번 실행해도 안전해요.
--
-- 되돌리기(필요하면):
--   drop trigger if exists cast_changes_sched_ins on public.cast_changes;
--   drop trigger if exists cast_changes_sched_upd on public.cast_changes;
--   drop trigger if exists cast_changes_sched_del on public.cast_changes;
--   drop function if exists public.sched_touch_cast_changes();
--   drop table if exists public.cast_changes;

create table if not exists public.cast_changes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete cascade,
  from_member_id uuid references public.cast_members (id) on delete set null,
  from_name text not null default '' check (char_length(from_name) <= 100),
  to_member_id uuid references public.cast_members (id) on delete set null,
  to_name text not null check (char_length(btrim(to_name)) between 1 and 100),
  unique (session_id, role_id)
);
create index if not exists cast_changes_role_idx on public.cast_changes (role_id);

alter table public.cast_changes enable row level security;
drop policy if exists "public read" on public.cast_changes;
drop policy if exists "admin insert" on public.cast_changes;
drop policy if exists "admin update" on public.cast_changes;
drop policy if exists "admin delete" on public.cast_changes;
create policy "public read" on public.cast_changes for select to anon, authenticated using (true);
create policy "admin insert" on public.cast_changes for insert to authenticated with check ((select public.is_admin()));
create policy "admin update" on public.cast_changes for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin delete" on public.cast_changes for delete to authenticated using ((select public.is_admin()));
grant select on public.cast_changes to anon, authenticated;
grant insert, update, delete on public.cast_changes to authenticated;
revoke insert, update, delete, truncate on public.cast_changes from anon;
revoke truncate on public.cast_changes from authenticated;

-- 공연의 '일정 수정일' 적기 (0020과 같은 방식, 문장 단위)
create or replace function public.sched_touch_cast_changes() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.shows set schedule_updated_at = now()
     where id in (select distinct s.show_id from old_rows r join public.sessions s on s.id = r.session_id);
  else
    update public.shows set schedule_updated_at = now()
     where id in (select distinct s.show_id from new_rows r join public.sessions s on s.id = r.session_id);
  end if;
  return null;
end $$;

drop trigger if exists cast_changes_sched_ins on public.cast_changes;
drop trigger if exists cast_changes_sched_upd on public.cast_changes;
drop trigger if exists cast_changes_sched_del on public.cast_changes;
create trigger cast_changes_sched_ins after insert on public.cast_changes
  referencing new table as new_rows for each statement execute function public.sched_touch_cast_changes();
create trigger cast_changes_sched_upd after update on public.cast_changes
  referencing new table as new_rows for each statement execute function public.sched_touch_cast_changes();
create trigger cast_changes_sched_del after delete on public.cast_changes
  referencing old table as old_rows for each statement execute function public.sched_touch_cast_changes();
