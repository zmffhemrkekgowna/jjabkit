import type { Session, Show } from "@/types/show";
import { isHex6 } from "./color";
import { castIds } from "./multiCast";

export interface MyItem { show: Show; session: Session; hit: string[] }
export interface Appearance { show: Show; roleName: string; count: number }

/** 공연 대표색. 관리자가 정한 스케줄 색이 있으면 그 색, 없으면 포스터 그라데이션의 가운데 색이에요. 달력 카드 색으로 써서 공연을 구분해요. */
export const showColor = (s: Pick<Show, "grad"> & { color?: string }) => (s.color && isHex6(s.color) ? s.color : s.grad.split(",")[1] ?? "#888");

/** 관심 배우(names) 중 한 명이라도 출연하는 모든 공연의 회차를 날짜순으로 모아요. */
export function buildMySchedule(shows: Show[], names: Set<string>): MyItem[] {
  const items: MyItem[] = [];
  for (const show of shows) {
    const nameOf = new Map<string, string>();
    show.roles.forEach((r) => r.actors.forEach((a) => nameOf.set(a.id, a.n)));
    for (const session of show.sessions) {
      const hit = show.roles
        .flatMap((r) => castIds(session, r.id).map((id) => nameOf.get(id)))
        .filter((n): n is string => !!n && names.has(n));
      if (hit.length > 0) items.push({ show, session, hit });
    }
  }
  return items.sort((a, b) =>
    (a.session.date + a.session.time + a.show.title).localeCompare(b.session.date + b.session.time + b.show.title));
}

/** 배우 한 명(이름)이 출연하는 공연·배역과 회차 수 */
export function appearancesOf(shows: Show[], name: string): Appearance[] {
  return shows.flatMap((show) => {
    if (show.genre === "콘서트") { // 콘서트의 배역은 출연 슬롯이라, 슬롯 이름 대신 '콘서트 출연' 한 줄로 합치고 회차는 중복 없이 세요
      const ids = show.roles.flatMap((r) => r.actors.filter((a) => a.n === name).map((a) => [r.id, a.id] as const));
      if (ids.length === 0) return [];
      return [{ show, roleName: "콘서트 출연", count: show.sessions.filter((s) => ids.some(([rid, aid]) => s.cast[rid] === aid)).length }];
    }
    return show.roles.flatMap((r) =>
      r.actors.filter((a) => a.n === name).map((a) => ({
        show, roleName: r.name, count: show.sessions.filter((s) => castIds(s, r.id).includes(a.id)).length,
      })));
  });
}
