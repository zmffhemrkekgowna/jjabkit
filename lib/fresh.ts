import type { Show } from "@/types/show";

/** 공연 목록 배지가 떠 있는 기간(일). 등록·수정한 날을 1일째로 쳐서 7일째까지 보여요. */
export const FRESH_DAYS = 7;

/** ISO 시각 → 한국 시간 날짜 'YYYY-MM-DD'. 비었거나 잘못된 값이면 "" */
export function kstDate(iso: string | undefined | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
}

const dayNo = (d: string) => { const [y, m, n] = d.split("-").map(Number); return Date.UTC(y, m - 1, n) / 86400000; };

/** day가 today 기준 최근 FRESH_DAYS일 안(오늘 포함)이면 true */
function within(day: string, today: string): boolean {
  if (!day) return false;
  const diff = dayNo(today) - dayNo(day);
  return diff >= 0 && diff < FRESH_DAYS;
}

/**
 * 사용자 목록 배지. NEW: 처음 등록하고 7일 동안. UPDATE: 그 뒤 최근 7일 안에 회차·캐스팅이 바뀐 공연.
 * 둘 다 해당하면 NEW만. 날짜는 화면에서 '오늘'과 비교해서, 캐시된 페이지라도 7일이 지나면 저절로 사라져요.
 */
export function freshBadge(show: Pick<Show, "created" | "schedUpdated">, today: string): "new" | "update" | null {
  if (within(kstDate(show.created), today)) return "new";
  if (within(kstDate(show.schedUpdated), today)) return "update";
  return null;
}

/** 'YYYY-MM-DD' → 'M/D' */
export const md = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");

export type Coverage = "none" | "part" | "done" | "unknown";

/**
 * 관리자 목록의 업로드 현황. last: 올라간 마지막 회차 날짜.
 * none: 회차 0개 / part: 마지막 회차가 종료일보다 앞 / done: 종료일까지 올림 / unknown: 종료일이 비어 비교할 수 없음
 */
export function coverageOf(show: Pick<Show, "end" | "sessions">): { last: string; state: Coverage } {
  let last = "";
  for (const s of show.sessions) if (s.date > last) last = s.date;
  if (!last) return { last, state: "none" };
  if (!show.end) return { last, state: "unknown" };
  return { last, state: last >= show.end ? "done" : "part" };
}
