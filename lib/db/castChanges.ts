import type { SupabaseClient } from "@supabase/supabase-js";
import type { Session, Show } from "@/types/show";
import { castIds, withCast } from "@/lib/multiCast";

/**
 * 캐스팅 변경(DB 0021 cast_changes). 원래 캐스팅(session_cast)은 그대로 두고, 사용자 화면에서 읽을 때만 위에 덧씌워요.
 * 관리자 화면은 덧씌우지 않은 원래 캐스팅을 써요(회차 저장 때 바뀐 배우가 원본에 들어가면 안 돼서요).
 */
export interface CastChange {
  id: string;
  session_id: string;
  role_id: string;
  from_member_id: string | null;
  from_name: string;
  to_member_id: string | null;
  to_name: string;
  created_at: string;
  updated_at: string;
}
export interface CastChangeInput {
  session_id: string; role_id: string;
  from_member_id: string | null; from_name: string;
  to_member_id: string; to_name: string;
}

const COLS = "id,session_id,role_id,from_member_id,from_name,to_member_id,to_name,created_at,updated_at";
const missing = (m: string) => /cast_changes/i.test(m) && /does not exist|not find|schema cache/i.test(m);

/** 사용자 화면용. 표가 아직 없거나(0021 미실행) 읽기에 실패하면 빈 목록 — 공연 화면은 원래 캐스팅으로 그대로 보여요. */
export async function fetchCastChangesForShows(db: SupabaseClient, showId?: string): Promise<CastChange[]> {
  try {
    const q = showId
      ? db.from("cast_changes").select(`${COLS},sessions!inner(show_id)`).eq("sessions.show_id", showId)
      : db.from("cast_changes").select(COLS);
    const { data, error } = await q.limit(5000);
    if (error || !Array.isArray(data)) return [];
    return data as unknown as CastChange[];
  } catch { return []; }
}

/**
 * 바뀐 배우를 회차 캐스팅 위에 덧씌워요(새 객체를 만들어서, 받은 shows는 바꾸지 않아요).
 * - session.cast[배역] = 바뀐 배우 id → 배우 필터·오늘공연·내 일정·목록형이 모두 바뀐 배우 기준이 돼요.
 * - session.changes[바뀐 배우 id] = 변경 전 배우 이름 → 달력형·회차 상세에서 취소선으로 보여 줘요.
 * 한 배역에 여러 명인 회차는 '변경 전 배우' 자리만 바꿔요(그 배우가 명단에 없으면 덧씌우지 않아요).
 * 바뀐 배우가 그 배역에서 지워졌으면(to_member_id 없음·배역에 없음) 그 변경은 덧씌우지 않아요.
 */
export function applyCastChanges(shows: Show[], changes: CastChange[]): Show[] {
  if (!changes.length) return shows;
  const bySession = new Map<string, CastChange[]>();
  for (const c of changes) { const l = bySession.get(c.session_id) ?? []; l.push(c); bySession.set(c.session_id, l); }
  return shows.map((show) => {
    if (!show.sessions.some((s) => bySession.has(s.id))) return show;
    const members = new Map<string, Set<string>>(show.roles.map((r) => [r.id, new Set(r.actors.map((a) => a.id))]));
    return {
      ...show,
      sessions: show.sessions.map((s) => {
        const list = bySession.get(s.id);
        if (!list) return s;
        let next: Session = s; const from: Record<string, string> = {};
        for (const c of list) {
          if (!c.to_member_id || !members.get(c.role_id)?.has(c.to_member_id)) continue;
          const ids = castIds(next, c.role_id), to = c.to_member_id;
          if (ids.includes(to)) continue; // 원래 캐스팅에 이미 바뀐 배우가 있으면 표시할 변경이 없어요
          if (ids.length > 1) {
            if (!ids.includes(c.from_member_id ?? "")) continue;
            next = { ...next, ...withCast(next, c.role_id, ids.map((id) => (id === c.from_member_id ? to : id))) };
          } else next = { ...next, ...withCast(next, c.role_id, [to]) };
          from[to] = c.from_name || "미정";
        }
        return Object.keys(from).length ? { ...next, changes: from } : s;
      }),
    };
  });
}

/* ---------- 관리자 ---------- */
/** 관리자 목록. 0021을 아직 안 돌렸으면 null(안내 문구를 보여 줘요). */
export async function listCastChanges(db: SupabaseClient): Promise<CastChange[] | null> {
  const { data, error } = await db.from("cast_changes").select(COLS).order("created_at", { ascending: false }).limit(5000);
  if (error) { if (missing(error.message)) return null; throw new Error(error.message); }
  return (data ?? []) as CastChange[];
}
export async function addCastChange(db: SupabaseClient, v: CastChangeInput): Promise<void> {
  const { error } = await db.from("cast_changes").insert(v);
  if (error) throw new Error(error.message);
}
export async function updateCastChange(db: SupabaseClient, id: string, v: CastChangeInput): Promise<void> {
  const { error } = await db.from("cast_changes").update({ ...v, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}
export async function deleteCastChange(db: SupabaseClient, id: string): Promise<CastChange | null> {
  const { data, error } = await db.from("cast_changes").delete().eq("id", id).select(COLS).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CastChange | null) ?? null;
}
/** 삭제 실행 취소용: 지운 줄을 같은 id로 다시 넣어요. */
export async function restoreCastChange(db: SupabaseClient, c: CastChange): Promise<void> {
  const { error } = await db.from("cast_changes").insert({
    id: c.id, session_id: c.session_id, role_id: c.role_id, from_member_id: c.from_member_id, from_name: c.from_name,
    to_member_id: c.to_member_id, to_name: c.to_name, created_at: c.created_at, updated_at: c.updated_at,
  });
  if (error) throw new Error(error.message);
}
