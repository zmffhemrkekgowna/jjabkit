-- 0024: 한 회차·한 배역에 배우 여러 명 (session_cast에 순번 칸 1개 + 저장 함수 9개 고침)
--   * 스페셜 데이처럼 한 배역의 배우들이 함께 출연하는 회차를 위한 변경이에요.
--   * slot: 같은 회차·같은 배역 안의 순번(0부터). 기존 줄은 모두 0이라 지금 캐스팅은 그대로예요.
--   * 기본키를 (회차, 배역) → (회차, 배역, 순번)으로 바꾸고, 같은 배우가 같은 회차·배역에 두 번 들어가지 않게 막아요.
--   * 저장 함수의 cast는 예전 모양({배역: 배우})을 그대로 받고, 여러 명이면 {배역: [배우, 배우, …]}도 받아요. 그래서 예전 화면·예전 백업 파일도 그대로 동작해요.
--   * 캐스팅 변경(cast_changes): 배역당 하나 → 배역의 '변경 전 배우'당 하나로 바꿔요(6명 중 2명이 바뀌어도 각각 등록).
--   * 0001~0023을 먼저 실행한 뒤 실행하세요. 여러 번 실행해도 안전해요. 권한(RLS·함수 실행 권한)은 그대로예요.
--
-- 되돌리기(필요하면): 배우가 여러 명인 회차의 2번째 배우부터 지운 뒤 기본키를 돌리고, 아래 함수들은 0002·0008·0009·0014~0020 파일의 정의를 다시 실행하세요.
--   delete from public.session_cast where slot > 0;
--   alter table public.session_cast drop constraint session_cast_pkey, add primary key (session_id, role_id), drop constraint session_cast_member_once, drop column slot;

begin;

alter table public.session_cast add column if not exists slot smallint not null default 0;
alter table public.session_cast drop constraint if exists session_cast_slot_check;
alter table public.session_cast add constraint session_cast_slot_check check (slot between 0 and 99);
alter table public.session_cast drop constraint if exists session_cast_pkey;
alter table public.session_cast add constraint session_cast_pkey primary key (session_id, role_id, slot);
alter table public.session_cast drop constraint if exists session_cast_member_once;
alter table public.session_cast add constraint session_cast_member_once unique (session_id, role_id, cast_member_id);

alter table public.cast_changes drop constraint if exists cast_changes_session_id_role_id_key;
alter table public.cast_changes drop constraint if exists cast_changes_session_role_from_key;
alter table public.cast_changes add constraint cast_changes_session_role_from_key unique (session_id, role_id, from_name);

-- cast({배역: 배우} 또는 {배역: [배우, …]})를 한 줄에 배우 한 명씩 펼쳐요.
create or replace function public.cast_items(p_cast jsonb)
 returns table (k text, v text, slot smallint)
 language sql immutable set search_path to ''
as $function$
  select e.key, x.v, (x.i - 1)::smallint
    from jsonb_each(coalesce(p_cast, '{}'::jsonb)) e
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.value) = 'array' then e.value else jsonb_build_array(e.value) end) with ordinality x(v, i)
$function$;
revoke all on function public.cast_items(jsonb) from public, anon;
grant execute on function public.cast_items(jsonb) to authenticated;

-- 회차 저장
CREATE OR REPLACE FUNCTION public.save_session(p_id uuid, p_show_id uuid, p_date date, p_time time without time zone, p_curtain boolean, p_timesale boolean, p_cast jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if p_id is null then
    insert into public.sessions (show_id, starts_on, starts_at, is_curtain_call, is_time_sale)
    values (p_show_id, p_date, p_time, p_curtain, p_timesale)
    returning id into v_id;
  else
    update public.sessions
       set starts_on = p_date, starts_at = p_time,
           is_curtain_call = p_curtain, is_time_sale = p_timesale
     where id = p_id and show_id = p_show_id
    returning id into v_id;
    if v_id is null then
      raise exception 'session not found';
    end if;
    delete from public.session_cast where session_id = v_id;
  end if;

  insert into public.session_cast (session_id, role_id, cast_member_id, slot)
  select v_id, k::uuid, nullif(v, '')::uuid, slot from public.cast_items(p_cast);

  return v_id;
end $function$;

-- 여러 회차 일괄 수정
CREATE OR REPLACE FUNCTION public.bulk_update_sessions(p_show_id uuid, p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare it jsonb; v_id uuid; v_n integer := 0;
begin
  if not (select public.is_admin()) then raise exception 'permission denied: admin only'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'p_items must be a json array'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    update public.sessions
       set starts_on = (it ->> 'date')::date, starts_at = (it ->> 'time')::time,
           is_curtain_call = coalesce((it ->> 'curtain')::boolean, is_curtain_call),
           is_time_sale = coalesce((it ->> 'timesale')::boolean, is_time_sale)
     where id = (it ->> 'id')::uuid and show_id = p_show_id
    returning id into v_id;
    if v_id is null then raise exception 'session not found: %', it ->> 'id'; end if;
    if it ? 'cast' then
      delete from public.session_cast where session_id = v_id;
      insert into public.session_cast (session_id, role_id, cast_member_id, slot)
      select v_id, k::uuid, nullif(v, '')::uuid, slot from public.cast_items(it -> 'cast');
    end if;
    v_n := v_n + 1;
    v_id := null;
  end loop;
  return v_n;
end $function$;

-- 삭제한 회차 되살리기
CREATE OR REPLACE FUNCTION public.restore_sessions(p_show_id uuid, p_sessions jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s jsonb; c record; v_restored integer := 0; v_uncast integer := 0; v_dropped integer := 0; v_cm uuid;
begin
  if not (select public.is_admin()) then raise exception 'permission denied: admin only'; end if;
  if jsonb_typeof(p_sessions) is distinct from 'array' then raise exception 'p_sessions must be a json array'; end if;
  for s in select * from jsonb_array_elements(p_sessions) loop
    insert into public.sessions (id, show_id, starts_on, starts_at, is_curtain_call, is_time_sale)
    values ((s ->> 'id')::uuid, p_show_id, (s ->> 'date')::date, (s ->> 'time')::time,
            coalesce((s ->> 'curtain')::boolean, false), coalesce((s ->> 'timesale')::boolean, false));
    v_restored := v_restored + 1;
    for c in select k::uuid as role_id, nullif(v, '')::uuid as cm, slot from public.cast_items(s -> 'cast') loop
      if not exists (select 1 from public.roles r where r.id = c.role_id and r.show_id = p_show_id) then v_dropped := v_dropped + 1; continue; end if;
      v_cm := c.cm;
      if v_cm is not null and not exists (select 1 from public.cast_members m where m.id = v_cm and m.role_id = c.role_id) then v_cm := null; v_uncast := v_uncast + 1; end if;
      insert into public.session_cast (session_id, role_id, cast_member_id, slot) values ((s ->> 'id')::uuid, c.role_id, v_cm, c.slot);
    end loop;
  end loop;
  return jsonb_build_object('restored', v_restored, 'uncast', v_uncast, 'dropped', v_dropped);
end $function$;

-- 삭제한 공연 되살리기 (0024 전에 지운 공연의 원본에는 slot이 없어서 0으로 넣어요)
CREATE OR REPLACE FUNCTION public.restore_show_bundle(p_bundle jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_id uuid; c record; v_cm uuid; v_uncast integer := 0; v_dropped integer := 0;
begin
  if not (select public.is_admin()) then raise exception 'permission denied: admin only'; end if;
  v_id := (p_bundle -> 'show' ->> 'id')::uuid;
  if v_id is null then raise exception 'invalid bundle: show id missing'; end if;
  insert into public.shows select * from jsonb_populate_record(null::public.shows, p_bundle -> 'show');
  insert into public.roles select * from jsonb_populate_recordset(null::public.roles, coalesce(p_bundle -> 'roles', '[]'::jsonb));
  insert into public.cast_members select * from jsonb_populate_recordset(null::public.cast_members, coalesce(p_bundle -> 'cast_members', '[]'::jsonb));
  insert into public.sessions select * from jsonb_populate_recordset(null::public.sessions, coalesce(p_bundle -> 'sessions', '[]'::jsonb));
  for c in select * from jsonb_populate_recordset(null::public.session_cast, coalesce(p_bundle -> 'session_cast', '[]'::jsonb)) loop
    if not exists (select 1 from public.roles r where r.id = c.role_id and r.show_id = v_id)
       or not exists (select 1 from public.sessions x where x.id = c.session_id and x.show_id = v_id) then v_dropped := v_dropped + 1; continue; end if;
    v_cm := c.cast_member_id;
    if v_cm is not null and not exists (select 1 from public.cast_members m where m.id = v_cm and m.role_id = c.role_id) then v_cm := null; v_uncast := v_uncast + 1; end if;
    insert into public.session_cast (session_id, role_id, cast_member_id, slot) values (c.session_id, c.role_id, v_cm, coalesce(c.slot, 0));
  end loop;
  if jsonb_array_length(coalesce(p_bundle -> 'events', '[]'::jsonb)) > 0 then
    if to_regclass('public.events') is null then raise exception 'events table missing (run 0004)'; end if;
    execute 'insert into public.events select * from jsonb_populate_recordset(null::public.events, $1)' using p_bundle -> 'events';
  end if;
  return jsonb_build_object('uncast', v_uncast, 'dropped', v_dropped);
end $function$;

-- 백업 JSON 복구
CREATE OR REPLACE FUNCTION public.import_shows(p_data jsonb, p_replace boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  s jsonb; r jsonb; ss jsonb; c record;
  v_show uuid; v_role uuid; v_sess uuid; v_mem uuid;
  actor text; n integer := 0; sort_i integer; sort_j integer;
begin
  if not (select public.is_admin()) then
    raise exception 'permission denied: admin only';
  end if;
  if jsonb_typeof(p_data -> 'shows') is distinct from 'array' then
    raise exception 'invalid backup: shows must be an array';
  end if;
  if jsonb_array_length(p_data -> 'shows') > 200 then
    raise exception 'invalid backup: too many shows';
  end if;

  if p_replace then
    delete from public.shows where true;
  end if;

  for s in select * from jsonb_array_elements(p_data -> 'shows') loop
    insert into public.shows (title, genre, status, start_date, end_date, venue, region,
                              age_rating, runtime_text, early_bird_text, poster_url, poster_palette, schedule_color)
    values (
      s ->> 'title',
      coalesce(s ->> 'genre', '뮤지컬'),
      coalesce(s ->> 'status', 'upcoming'),
      nullif(s ->> 'start', '')::date,
      nullif(s ->> 'end', '')::date,
      coalesce(s ->> 'venue', ''), coalesce(s ->> 'region', '서울'),
      coalesce(s ->> 'age', ''), coalesce(s ->> 'run', ''), coalesce(s ->> 'eb', ''),
      nullif(s ->> 'img', ''),
      coalesce(nullif(s ->> 'grad', ''), '#1c2b4a,#3b1d4f,#8B1E3F'),
      case when (s ->> 'color') ~ '^#[0-9a-fA-F]{6}$' then s ->> 'color' else null end
    ) returning id into v_show;

    sort_i := 0;
    for r in select * from jsonb_array_elements(coalesce(s -> 'roles', '[]'::jsonb)) loop
      insert into public.roles (show_id, name, short_name, sort_order)
      values (v_show, r ->> 'name', coalesce(r ->> 'short', r ->> 'name'), sort_i)
      returning id into v_role;
      sort_i := sort_i + 1;
      sort_j := 0;
      for actor in select jsonb_array_elements_text(coalesce(r -> 'actors', '[]'::jsonb)) loop
        insert into public.cast_members (role_id, name, sort_order) values (v_role, actor, sort_j);
        sort_j := sort_j + 1;
      end loop;
    end loop;

    for ss in select * from jsonb_array_elements(coalesce(s -> 'sessions', '[]'::jsonb)) loop
      insert into public.sessions (show_id, starts_on, starts_at, is_curtain_call, is_time_sale)
      values (v_show, (ss ->> 'date')::date, (ss ->> 'time')::time,
              coalesce((ss ->> 'curtain')::boolean, false), coalesce((ss ->> 'timesale')::boolean, false))
      returning id into v_sess;

      for c in select k as key, coalesce(v, '') as value, slot from public.cast_items(ss -> 'cast') loop
        select id into v_role from public.roles where show_id = v_show and name = c.key;
        if v_role is null then
          raise exception 'invalid backup: unknown role "%" in show "%"', c.key, s ->> 'title';
        end if;
        v_mem := null;
        if c.value <> '' then
          select id into v_mem from public.cast_members where role_id = v_role and name = c.value;
          if v_mem is null then
            raise exception 'invalid backup: unknown actor "%" for role "%"', c.value, c.key;
          end if;
        end if;
        insert into public.session_cast (session_id, role_id, cast_member_id, slot) values (v_sess, v_role, v_mem, c.slot);
      end loop;
    end loop;
    n := n + 1;
  end loop;
  return n;
end $function$;

-- 일정 수정일 트리거
CREATE OR REPLACE FUNCTION public.sched_touch_session_cast()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
         join old_rows o on o.session_id = n.session_id and o.role_id = n.role_id and o.slot = n.slot
         join public.sessions s on s.id = n.session_id
        where o.cast_member_id is distinct from n.cast_member_id
     );
  end if;
  return null;
end $function$;

-- 엑셀 일괄 등록
CREATE OR REPLACE FUNCTION public.import_schedule(p_file_name text, p_file_hash text, p_total_rows integer, p_error_rows integer, p_skipped jsonb, p_update_cast boolean, p_link_event_title text, p_shows jsonb, p_events jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  sh jsonb; se jsonb; ce jsonb; ev jsonb;
  v_show uuid; v_new boolean; v_sid uuid; v_role uuid; v_cm uuid; v_inserted boolean; v_items jsonb; g record;
  v_key text; v_rname text; v_aname text; v_map jsonb := '{}'::jsonb;
  n_new_shows integer := 0; n_old_shows integer := 0; n_new_sessions integer := 0; n_old_sessions integer := 0;
  n_updated integer := 0; n_roles integer := 0; n_actors integer := 0; n_links integer := 0; n_sessions_total integer := 0;
  n_new_events integer := 0; n_old_events integer := 0; n_event_links integer := 0; n_filled_links integer := 0; n_fill integer;
  v_link text; v_start date; v_end date; v_log uuid; v_has_events boolean := to_regclass('public.events') is not null;
  v_etitle text; v_es date; v_ee date; v_elink text;
begin
  if not (select public.is_admin()) then raise exception 'permission denied: admin only'; end if;
  if jsonb_typeof(p_shows) is distinct from 'array' then raise exception 'p_shows must be a json array'; end if;
  if jsonb_typeof(coalesce(p_events, '[]'::jsonb)) is distinct from 'array' then raise exception 'p_events must be a json array'; end if;
  if jsonb_array_length(coalesce(p_events, '[]'::jsonb)) > 2000 then raise exception 'too many events (max 2000)'; end if;

  for sh in select * from jsonb_array_elements(p_shows) loop
    v_show := null; v_new := false;
    if sh ->> 'mode' = 'existing' and nullif(sh ->> 'show_id', '') is not null then
      v_show := (sh ->> 'show_id')::uuid;
      if not exists (select 1 from public.shows where id = v_show) then raise exception 'show not found: %', sh ->> 'show_id'; end if;
    else
      if coalesce((sh ->> 'force_new')::boolean, false) is not true then
        select id into v_show from public.shows
         where regexp_replace(lower(title), '\s', '', 'g') = regexp_replace(lower(sh ->> 'title'), '\s', '', 'g')
         order by created_at limit 1;
      end if;
      if v_show is null then
        -- schedule_color를 비워 두면 shows_auto_color 트리거가 팔레트 색을 채워요.
        insert into public.shows (title, genre, start_date, end_date, venue, age_rating, runtime_text)
        values (btrim(sh ->> 'title'), coalesce(nullif(sh ->> 'genre', ''), '뮤지컬'), nullif(sh ->> 'start', '')::date, nullif(sh ->> 'end', '')::date, coalesce(sh ->> 'venue', ''),
                coalesce(btrim(sh ->> 'age'), ''), coalesce(btrim(sh ->> 'run'), ''))
        returning id into v_show;
        v_new := true;
      end if;
    end if;
    if v_new then n_new_shows := n_new_shows + 1; else n_old_shows := n_old_shows + 1; end if;
    -- 이미 있던 공연은 관람등급·러닝타임이 '비어 있을 때만' 채워요. 이미 적힌 값은 절대 바꾸지 않고, 엑셀 칸이 비어 있어도 아무것도 지우지 않아요.
    if not v_new and (nullif(btrim(sh ->> 'age'), '') is not null or nullif(btrim(sh ->> 'run'), '') is not null) then
      update public.shows set
        age_rating   = case when btrim(age_rating) = ''   then coalesce(nullif(btrim(sh ->> 'age'), ''), age_rating)   else age_rating end,
        runtime_text = case when btrim(runtime_text) = '' then coalesce(nullif(btrim(sh ->> 'run'), ''), runtime_text) else runtime_text end
       where id = v_show
         and ((btrim(age_rating) = '' and nullif(btrim(sh ->> 'age'), '') is not null)
           or (btrim(runtime_text) = '' and nullif(btrim(sh ->> 'run'), '') is not null));
    end if;
    if nullif(sh ->> 'key', '') is not null then v_map := v_map || jsonb_build_object(sh ->> 'key', v_show::text); end if;

    for se in select * from jsonb_array_elements(coalesce(sh -> 'sessions', '[]'::jsonb)) loop
      n_sessions_total := n_sessions_total + 1;
      if n_sessions_total > 5000 then raise exception 'too many sessions (max 5000)'; end if;
      insert into public.sessions (show_id, starts_on, starts_at)
      values (v_show, (se ->> 'date')::date, (se ->> 'time')::time)
      on conflict (show_id, starts_on, starts_at) do nothing
      returning id into v_sid;
      v_inserted := v_sid is not null;
      if not v_inserted then
        select id into v_sid from public.sessions where show_id = v_show and starts_on = (se ->> 'date')::date and starts_at = (se ->> 'time')::time;
        n_old_sessions := n_old_sessions + 1;
        if not coalesce(p_update_cast, false) then continue; end if;
      else
        n_new_sessions := n_new_sessions + 1;
      end if;

      v_items := '[]'::jsonb;
      for ce in select * from jsonb_array_elements(coalesce(se -> 'cast', '[]'::jsonb)) loop
        v_rname := btrim(coalesce(ce ->> 'role', '')); v_aname := btrim(coalesce(ce ->> 'actor', ''));
        if v_rname = '' or v_aname = '' then continue; end if;
        v_key := regexp_replace(lower(v_rname), '\s', '', 'g');
        select id into v_role from public.roles where show_id = v_show and regexp_replace(lower(name), '\s', '', 'g') = v_key order by sort_order, id limit 1;
        if v_role is null then
          insert into public.roles (show_id, name, short_name, sort_order)
          values (v_show, v_rname, coalesce(nullif(split_part(regexp_replace(v_rname, '[·\s]+', ' ', 'g'), ' ', 1), ''), v_rname),
                  coalesce((select max(sort_order) + 1 from public.roles where show_id = v_show), 0))
          returning id into v_role;
          n_roles := n_roles + 1;
        end if;
        v_key := regexp_replace(lower(v_aname), '\s', '', 'g');
        select id into v_cm from public.cast_members where role_id = v_role and regexp_replace(lower(name), '\s', '', 'g') = v_key order by sort_order, id limit 1;
        if v_cm is null then
          insert into public.cast_members (role_id, name, sort_order)
          values (v_role, v_aname, coalesce((select max(sort_order) + 1 from public.cast_members where role_id = v_role), 0))
          returning id into v_cm;
          n_actors := n_actors + 1;
        end if;
        v_items := v_items || jsonb_build_object('r', v_role, 'm', v_cm);
      end loop;

      -- 배역마다 엑셀에 적힌 순서대로 모아 넣어요. 같은 배역이 여러 번 나오면 함께 출연하는 배우예요.
      for g in
        select q.r, array_agg(q.m order by q.i) as ms
          from (select (x.it ->> 'r')::uuid as r, (x.it ->> 'm')::uuid as m, min(x.i) as i
                  from jsonb_array_elements(v_items) with ordinality x(it, i) group by 1, 2) q
         group by q.r
      loop
        if not v_inserted then
          if (select array_agg(sc.cast_member_id order by sc.slot) from public.session_cast sc where sc.session_id = v_sid and sc.role_id = g.r)
             is not distinct from g.ms then continue; end if;
          delete from public.session_cast where session_id = v_sid and role_id = g.r;
          n_updated := n_updated + 1;
        end if;
        insert into public.session_cast (session_id, role_id, cast_member_id, slot)
        select v_sid, g.r, u.m, (u.i - 1)::smallint from unnest(g.ms) with ordinality u(m, i);
      end loop;
    end loop;

    v_link := nullif(btrim(coalesce(sh ->> 'link', '')), '');
    if v_link is not null and nullif(btrim(coalesce(p_link_event_title, '')), '') is not null and v_has_events then
      if not exists (select 1 from public.events where show_id = v_show and link_url = v_link) then
        select start_date, end_date into v_start, v_end from public.shows where id = v_show;
        execute 'insert into public.events (title, starts_on, ends_on, link_url, show_id) values ($1, $2, $3, $4, $5)'
          using btrim(p_link_event_title), v_start, v_end, v_link, v_show;
        n_links := n_links + 1;
      end if;
    end if;
  end loop;

  -- 이벤트: 한 행 = 이벤트 하나. 같은 공연·같은 이름·같은 기간이 이미 있으면 건너뛰고, 그 밖에는 모두 새로 만들어요(기존 이벤트는 바꾸지 않아요).
  for ev in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) loop
    if not v_has_events then raise exception 'events table not found (run 0004 first)'; end if;
    v_show := null;
    if nullif(ev ->> 'show_key', '') is not null and v_map ? (ev ->> 'show_key') then v_show := (v_map ->> (ev ->> 'show_key'))::uuid;
    elsif nullif(ev ->> 'show_id', '') is not null then v_show := (ev ->> 'show_id')::uuid; end if;
    if v_show is null or not exists (select 1 from public.shows where id = v_show) then
      raise exception 'event show not found: %', coalesce(ev ->> 'title', '');
    end if;
    v_etitle := btrim(coalesce(ev ->> 'title', '')); v_es := nullif(ev ->> 'start', '')::date; v_ee := nullif(ev ->> 'end', '')::date;
    if v_etitle = '' or char_length(v_etitle) > 100 then raise exception 'invalid event title'; end if;
    if v_es is null or v_ee is null or v_es > v_ee then raise exception 'invalid event period: %', v_etitle; end if;
    -- 공지 링크: 앞뒤 공백만 빼고 그대로 저장해요(주소 안의 ?·&·=·% 등은 건드리지 않아요). 형식은 events 표의 검사(http/https, 500자)를 따라요.
    v_elink := nullif(btrim(coalesce(ev ->> 'link', '')), '');
    if v_elink is not null and (char_length(v_elink) > 500 or v_elink !~* '^https?://' or v_elink ~ '\s') then
      raise exception 'invalid event link: %', v_etitle;
    end if;
    if exists (select 1 from public.events
                where show_id = v_show and starts_on = v_es and coalesce(ends_on, starts_on) = v_ee
                  and regexp_replace(lower(title), '\s', '', 'g') = regexp_replace(lower(v_etitle), '\s', '', 'g')) then
      n_old_events := n_old_events + 1;
      if v_elink is not null then
        -- 이미 있는 이벤트: 공지 링크가 비어 있을 때만 채워요(다른 칸·이미 적힌 링크는 바꾸지 않아요).
        update public.events set link_url = v_elink
         where show_id = v_show and starts_on = v_es and coalesce(ends_on, starts_on) = v_ee
           and regexp_replace(lower(title), '\s', '', 'g') = regexp_replace(lower(v_etitle), '\s', '', 'g')
           and nullif(btrim(coalesce(link_url, '')), '') is null;
        get diagnostics n_fill = row_count;
        n_filled_links := n_filled_links + n_fill;
      end if;
    else
      insert into public.events (title, starts_on, ends_on, show_id, link_url) values (v_etitle, v_es, v_ee, v_show, v_elink);
      n_new_events := n_new_events + 1;
      if v_elink is not null then n_event_links := n_event_links + 1; end if;
    end if;
  end loop;

  insert into public.schedule_imports (file_name, file_hash, total_rows, error_rows, new_shows, existing_shows, new_sessions, existing_sessions,
                                       updated_casts, new_roles, new_actors, link_events, update_cast, skipped, new_events, existing_events)
  values (left(coalesce(p_file_name, ''), 200), left(coalesce(p_file_hash, ''), 80), coalesce(p_total_rows, 0), coalesce(p_error_rows, 0),
          n_new_shows, n_old_shows, n_new_sessions, n_old_sessions, n_updated, n_roles, n_actors, n_links, coalesce(p_update_cast, false),
          coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(coalesce(p_skipped, '[]'::jsonb)) x limit 300) q), '[]'::jsonb),
          n_new_events, n_old_events)
  returning id into v_log;

  return jsonb_build_object('log_id', v_log, 'new_shows', n_new_shows, 'existing_shows', n_old_shows, 'new_sessions', n_new_sessions,
    'existing_sessions', n_old_sessions, 'updated_casts', n_updated, 'new_roles', n_roles, 'new_actors', n_actors, 'link_events', n_links,
    'new_events', n_new_events, 'existing_events', n_old_events, 'event_links', n_event_links, 'filled_links', n_filled_links);
end $function$;

-- 배우 이름 변경: 합칠 두 배우가 같은 회차·같은 배역에 함께 있으면 한 줄만 남겨요(지운 줄은 이력에 적어 되돌릴 수 있어요)
CREATE OR REPLACE FUNCTION public.rename_actor(p_old text, p_new text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_old text := btrim(coalesce(p_old, '')); v_new text := btrim(coalesce(p_new, ''));
  m record; e uuid; v_sess uuid[]; v_dups jsonb; v_renamed uuid[] := '{}'; v_merges jsonb := '[]'::jsonb;
  n_ren integer := 0; n_mer integer := 0; n_shows integer; n_sessions integer; v_log uuid;
begin
  if not (select public.is_admin()) then raise exception '관리자만 사용할 수 있어요.' using errcode = '42501'; end if;
  if v_old = '' or v_new = '' then raise exception '기존 이름과 새 이름을 모두 입력해 주세요.'; end if;
  if char_length(v_new) > 50 then raise exception '새 이름이 너무 길어요(50자 이하).'; end if;
  if v_old = v_new then raise exception '기존 이름과 새 이름이 같아요.'; end if;
  if not exists (select 1 from public.cast_members where name = v_old) then raise exception '‘%’ 이름의 배우를 찾지 못했어요.', v_old; end if;

  -- 영향 범위(변경 전에 계산): 공연 수·회차 수
  select count(distinct r.show_id) into n_shows from public.cast_members c join public.roles r on r.id = c.role_id where c.name = v_old;
  select count(*) into n_sessions from public.session_cast sc join public.cast_members c on c.id = sc.cast_member_id where c.name = v_old;

  for m in select c.id, c.role_id, c.sort_order from public.cast_members c where c.name = v_old order by c.role_id, c.sort_order, c.id loop
    select id into e from public.cast_members where role_id = m.role_id and name = v_new and id <> m.id order by sort_order, id limit 1;
    if e is null then
      update public.cast_members set name = v_new where id = m.id;
      v_renamed := v_renamed || m.id; n_ren := n_ren + 1;
    else
      select coalesce(jsonb_agg(jsonb_build_object('session_id', a.session_id, 'slot', a.slot)), '[]'::jsonb) into v_dups
        from public.session_cast a where a.cast_member_id = m.id and a.role_id = m.role_id
         and exists (select 1 from public.session_cast b where b.session_id = a.session_id and b.role_id = a.role_id and b.cast_member_id = e);
      delete from public.session_cast a where a.cast_member_id = m.id and a.role_id = m.role_id
         and exists (select 1 from public.session_cast b where b.session_id = a.session_id and b.role_id = a.role_id and b.cast_member_id = e);
      select coalesce(array_agg(session_id), '{}') into v_sess from public.session_cast where cast_member_id = m.id and role_id = m.role_id;
      update public.session_cast set cast_member_id = e where cast_member_id = m.id and role_id = m.role_id;
      delete from public.cast_members where id = m.id;
      v_merges := v_merges || jsonb_build_object('role_id', m.role_id, 'from_id', m.id, 'from_sort', m.sort_order, 'into_id', e, 'session_ids', to_jsonb(v_sess), 'dups', v_dups);
      n_mer := n_mer + 1;
    end if;
  end loop;

  insert into public.actor_renames (old_name, new_name, renamed_ids, merges, member_count, show_count, session_count)
  values (v_old, v_new, v_renamed, v_merges, n_ren + n_mer, n_shows, n_sessions) returning id into v_log;
  return jsonb_build_object('log_id', v_log, 'renamed', n_ren, 'merged', n_mer, 'shows', n_shows, 'sessions', n_sessions);
end $function$;

-- 배우 이름 변경 되돌리기
CREATE OR REPLACE FUNCTION public.undo_actor_rename(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  l public.actor_renames%rowtype; mg jsonb; n_back integer := 0; n_split integer := 0; n_skip integer := 0; n integer; v_sid uuid;
begin
  if not (select public.is_admin()) then raise exception '관리자만 사용할 수 있어요.' using errcode = '42501'; end if;
  select * into l from public.actor_renames where id = p_id for update;
  if not found then raise exception '변경 이력을 찾지 못했어요.'; end if;
  if l.undone_at is not null then raise exception '이미 되돌린 변경이에요.'; end if;

  -- 이름만 바뀐 줄: 아직 새 이름일 때만 옛 이름으로 돌려요(그 사이 다른 이름으로 바뀐 줄은 건드리지 않아요).
  update public.cast_members set name = l.old_name where id = any(l.renamed_ids) and name = l.new_name;
  get diagnostics n_back = row_count;
  n_skip := coalesce(array_length(l.renamed_ids, 1), 0) - n_back;

  -- 합쳐진 줄: 같은 id로 다시 만들고, 그때 옮겼던 회차만 되돌려요.
  for mg in select * from jsonb_array_elements(l.merges) loop
    if exists (select 1 from public.roles where id = (mg ->> 'role_id')::uuid)
       and exists (select 1 from public.cast_members where id = (mg ->> 'into_id')::uuid)
       and not exists (select 1 from public.cast_members where id = (mg ->> 'from_id')::uuid) then
      insert into public.cast_members (id, role_id, name, sort_order)
      values ((mg ->> 'from_id')::uuid, (mg ->> 'role_id')::uuid, l.old_name, (mg ->> 'from_sort')::int);
      for v_sid in select (x)::uuid from jsonb_array_elements_text(mg -> 'session_ids') x loop
        update public.session_cast set cast_member_id = (mg ->> 'from_id')::uuid
         where session_id = v_sid and role_id = (mg ->> 'role_id')::uuid and cast_member_id = (mg ->> 'into_id')::uuid;
      end loop;
      insert into public.session_cast (session_id, role_id, cast_member_id, slot)
      select s.id, (mg ->> 'role_id')::uuid, (mg ->> 'from_id')::uuid, (x ->> 'slot')::smallint
        from jsonb_array_elements(coalesce(mg -> 'dups', '[]'::jsonb)) x join public.sessions s on s.id = (x ->> 'session_id')::uuid
      on conflict do nothing;
      n_split := n_split + 1;
    else
      n_skip := n_skip + 1;
    end if;
  end loop;

  update public.actor_renames set undone_at = now(), undone_by = auth.uid() where id = p_id;
  return jsonb_build_object('restored', n_back, 'split', n_split, 'skipped', n_skip);
end $function$;

commit;
