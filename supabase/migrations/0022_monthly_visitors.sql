-- 0022: 월별 순방문자 + 관리자 월간 통계 (표 1개, 함수 2개 추가)
--   * 순방문자는 '그 달에 처음 들어온 브라우저 수'예요. 브라우저가 자기 저장소(localStorage)에 "이번 달 이미 셌음" 표시만 남기고,
--     그 달 첫 방문 때 record_visit()을 한 번 불러 숫자를 1 올려요.
--   * 개인정보 원칙(0010과 같음): 이 표에는 "달 · 숫자 · 집계 시작일"만 있어요. IP·쿠키·기기 식별값·User-Agent는 서버에 보내지도 저장하지도 않아요.
--     그래서 같은 사람이 다른 기기·브라우저로 들어오거나 브라우저 데이터를 지우면 다시 1명으로 세요.
--   * 과거 페이지뷰를 순방문자로 바꿔 계산하지 않아요. 이 마이그레이션 이전 달은 순방문자 기록이 없어요(화면에 '집계 없음').
--   * 달은 한국 시간(KST) 달력 기준이고, 서버 시각으로 정해요(브라우저 시각을 믿지 않아요). 관리자 접속은 세지 않아요.
--   * 기존 page_views_daily·record_pageview·get_pageview_stats는 바꾸지 않아요.
--   * 0001~0021을 먼저 실행한 뒤 SQL Editor에서 실행하세요. 여러 번 실행해도 안전해요.
--
-- 되돌리기(필요하면):
--   drop function if exists public.get_monthly_stats();
--   drop function if exists public.record_visit();
--   drop table if exists public.visitors_monthly;

create table if not exists public.visitors_monthly (
  month    date   primary key check (extract(day from month) = 1),  -- 그 달 1일
  visitors bigint not null default 0 check (visitors >= 0),
  since    date   not null                                         -- 그 달에 처음 센 날(한국 시간). 1일이 아니면 그 달은 일부만 센 거예요
);

alter table public.visitors_monthly enable row level security;
drop policy if exists "admin read" on public.visitors_monthly;
create policy "admin read" on public.visitors_monthly for select to authenticated using ((select public.is_admin()));
-- 쓰기 정책은 일부러 없어요: 아래 record_visit 함수로만 1씩 올라가요.
revoke all on public.visitors_monthly from anon, authenticated;
grant select on public.visitors_monthly to authenticated;

-- 이번 달 순방문자 1명 추가. 어떤 오류가 나도 밖으로 내보내지 않아요(통계 때문에 사이트 이용이 막히면 안 돼요).
create or replace function public.record_visit() returns void
language plpgsql security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'Asia/Seoul')::date;
begin
  if (select public.is_admin()) then return; end if;
  insert into public.visitors_monthly as t (month, visitors, since)
  values (date_trunc('month', v_day)::date, 1, v_day)
  on conflict (month) do update set visitors = t.visitors + 1;
exception when others then
  return;
end $$;

-- 관리자 월간 통계. 페이지뷰가 처음 쌓인 달부터 이번 달까지 한 달씩.
--   days = 그 달에서 실제로 집계한 날 수(페이지뷰 집계 시작일·오늘 사이에 들어가는 날만. 방문 0인 날도 포함) → 일평균 계산용
--   visitors/uv_since = 그 달 순방문자 줄이 없으면 null(화면은 전체 uv_since와 비교해 '집계 없음' 또는 0명으로 보여요)
create or replace function public.get_monthly_stats() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date; v_first date; r jsonb;
begin
  if not (select public.is_admin()) then raise exception 'permission denied: admin only'; end if;
  select min(view_date) into v_first from public.page_views_daily;
  if v_first is null then v_first := v_today; end if;
  select jsonb_build_object(
    'today_date', v_today,
    'pv_since', v_first,
    'uv_since', (select min(since) from public.visitors_monthly),  -- 순방문자를 처음 센 날(없으면 null). 이 날 이후 달에 줄이 없으면 0명
    'months', coalesce((
      select jsonb_agg(jsonb_build_object(
               'month', to_char(m.m, 'YYYY-MM'),
               'pv', coalesce((select sum(views) from public.page_views_daily p where p.view_date >= m.m and p.view_date < (m.m + interval '1 month')::date), 0),
               'days', greatest(0, (least((m.m + interval '1 month')::date - 1, v_today) - greatest(m.m, v_first)) + 1),
               'visitors', u.visitors,
               'uv_since', u.since
             ) order by m.m)
        from (select generate_series(date_trunc('month', v_first)::date, date_trunc('month', v_today)::date, interval '1 month')::date as m) m
        left join public.visitors_monthly u on u.month = m.m
    ), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke execute on function public.record_visit() from public;
revoke execute on function public.get_monthly_stats() from public, anon;
grant execute on function public.record_visit() to anon, authenticated;
grant execute on function public.get_monthly_stats() to authenticated;
