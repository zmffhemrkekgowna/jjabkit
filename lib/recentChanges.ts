import type { SupabaseClient } from "@supabase/supabase-js";

/** 소식 창의 '최근 캐스팅 변경' 한 줄(회차 하나의 배역 하나). */
export interface RecentChange { id: string; date: string; time: string; role: string; from: string; to: string }
/** 공연별 묶음. registered: 그 공연에서 가장 최근에 등록한 변경의 시각(ISO). */
export interface RecentChangeGroup { showId: string; title: string; registered: string; items: RecentChange[] }

/** DB 응답 한 줄(cast_changes + 회차·공연·배역). */
export interface RecentChangeRow {
  id: string; role_id: string; from_member_id?: string | null; from_name: string; to_member_id: string | null; to_name: string; created_at: string;
  roles: { name: string; short_name: string } | null;
  sessions: {
    show_id: string; is_cancelled?: boolean; starts_on: string; starts_at: string;
    shows: { title: string } | null;
    session_cast: { role_id: string; cast_member_id: string | null }[] | null;
  } | null;
}

const COLS = "id,role_id,from_member_id,from_name,to_member_id,to_name,created_at,roles(name,short_name),sessions!inner(show_id,starts_on,starts_at,is_cancelled,shows(title),session_cast(role_id,cast_member_id))";

/**
 * 오늘 이후 회차의 변경만 공연별로 묶어요. 최근에 등록한 공연이 위, 공연 안에서는 가까운 회차가 위예요.
 * 달력(applyCastChanges)과 같은 기준으로, 바뀐 배우가 지워졌거나 원래 캐스팅이 이미 바뀐 배우와 같으면 빼요.
 */
export function groupRecentChanges(rows: RecentChangeRow[], today: string): RecentChangeGroup[] {
  const by = new Map<string, RecentChangeGroup>();
  for (const r of rows) {
    const s = r.sessions;
    if (!s || !s.shows || !r.to_member_id || s.starts_on < today) continue;
    if (s.is_cancelled) continue; // 취소된 회차의 배우 변경은 알리지 않아요
    if ((s.session_cast ?? []).some((c) => c.role_id === r.role_id && c.cast_member_id === r.to_member_id)) continue;
    // 한 배역에 여러 명인 회차인데 변경 전 배우가 명단에 없으면, 달력에도 덧씌우지 않으니 빼요
    const same = (s.session_cast ?? []).filter((c) => c.role_id === r.role_id && c.cast_member_id);
    if (same.length > 1 && !same.some((c) => c.cast_member_id === r.from_member_id)) continue;
    const g = by.get(s.show_id) ?? { showId: s.show_id, title: s.shows.title.trim(), registered: "", items: [] };
    if (!g.registered || Date.parse(r.created_at) > Date.parse(g.registered)) g.registered = r.created_at;
    g.items.push({ id: r.id, date: s.starts_on, time: s.starts_at.slice(0, 5), role: r.roles?.short_name || r.roles?.name || "", from: r.from_name || "미정", to: r.to_name });
    by.set(s.show_id, g);
  }
  const key = (c: RecentChange) => `${c.date} ${c.time} ${c.role}`;
  for (const g of by.values()) g.items.sort((a, b) => key(a).localeCompare(key(b)));
  return [...by.values()].sort((a, b) => Date.parse(b.registered) - Date.parse(a.registered) || a.title.localeCompare(b.title));
}

/** 방문자 권한으로 읽기만 해요. 실패하면 오류를 던져요(화면이 안내 문구를 보여 줘요). */
export async function fetchRecentChanges(db: SupabaseClient, today: string): Promise<RecentChangeGroup[]> {
  const read = (cols: string) => db.from("cast_changes").select(cols).gte("sessions.starts_on", today).order("created_at", { ascending: false }).limit(500);
  let { data, error } = await read(COLS);
  if (error && /is_cancelled/i.test(error.message)) ({ data, error } = await read(COLS.replace(",is_cancelled", ""))); // 0023 미실행 DB
  if (error) throw new Error(error.message);
  return groupRecentChanges((data ?? []) as unknown as RecentChangeRow[], today);
}
