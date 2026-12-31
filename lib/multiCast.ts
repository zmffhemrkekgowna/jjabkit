import type { Session } from "@/types/show";

/**
 * 한 회차·한 배역에 배우가 여러 명인 경우(DB 0024, 스페셜 데이 등)를 다루는 도우미.
 * 첫 배우는 예전처럼 cast[배역]에, 함께 출연하는 나머지는 more[배역]에 순서대로 들어 있어요. 배역의 배우를 읽을 때는 castIds를 쓰세요.
 */
export type CastPart = Pick<Session, "cast" | "more">;

/** 이 회차에서 그 배역을 맡은 배우 id 전부(순서대로). 미정이면 빈 목록이에요. */
export const castIds = (s: CastPart, roleId: string): string[] => {
  const first = s.cast[roleId], rest = s.more?.[roleId];
  return rest ? [first, ...rest].filter(Boolean) : first ? [first] : [];
};

/** 한 배역에 배우가 2명 이상인 회차인지 */
export const isMulti = (s: CastPart): boolean => !!s.more && Object.keys(s.more).some((r) => castIds(s, r).length > 1);

/** 그 배역의 배우를 ids로 통째로 바꾼 새 캐스팅(빈 목록이면 미정). 다른 배역은 그대로예요. */
export function withCast(s: CastPart, roleId: string, ids: string[]): Required<CastPart> {
  const list = [...new Set(ids.filter(Boolean))];
  const more = { ...(s.more ?? {}) };
  if (list.length > 1) more[roleId] = list.slice(1); else delete more[roleId];
  return { cast: { ...s.cast, [roleId]: list[0] ?? "" }, more };
}

/** DB 저장 함수에 넘길 모양. 1명이면 예전과 똑같이 글자, 여러 명이면 배열이에요. */
export const castPayload = (s: CastPart): Record<string, string | string[]> =>
  Object.fromEntries([...new Set([...Object.keys(s.cast), ...Object.keys(s.more ?? {})])].map((r) => { const ids = castIds(s, r); return [r, ids.length > 1 ? ids : ids[0] ?? ""]; }));

/** DB 줄(순번 순서) → 화면 모양. 배우가 지워져 비어 있는 줄은, 같은 배역에 다른 배우가 있으면 빼요. */
export function castFromRows(rows: { role_id: string; cast_member_id: string | null }[]): CastPart {
  const cast: Record<string, string> = {}, more: Record<string, string[]> = {};
  for (const c of rows) {
    const id = c.cast_member_id ?? "";
    if (!cast[c.role_id]) cast[c.role_id] = id; else if (id) (more[c.role_id] ??= []).push(id);
  }
  return Object.keys(more).length ? { cast, more } : { cast };
}
