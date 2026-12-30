import type { Session, Show } from "@/types/show";

const mmdd = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;

/** 오늘 이후(오늘 포함)의 취소 회차, 날짜·시간순 */
export const upcomingCancelled = (show: Pick<Show, "sessions">, today: string): Session[] =>
  show.sessions.filter((s) => s.cancelled && s.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

/** 공연 목록 배지 글자: 하나면 '1.2 14:00 취소', 여러 개면 '3회차 취소', 없으면 "" */
export function cancelLabel(show: Pick<Show, "sessions">, today: string): string {
  const l = upcomingCancelled(show, today);
  return l.length === 0 ? "" : l.length === 1 ? `${mmdd(l[0].date)} ${l[0].time} 취소` : `${l.length}회차 취소`;
}
