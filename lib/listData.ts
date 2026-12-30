import type { Show } from "@/types/show";

/**
 * 홈(공연 목록)에 보낼 공연 데이터를 가볍게 줄여요.
 * 홈 화면이 실제로 쓰는 것만 남겨요:
 * - 공연 정보(제목·장르·기간·포스터 등): 목록·상태·정렬
 * - 배역·배우 이름: 배우 이름 검색
 * - 회차의 id·날짜·시간: 이 브라우저의 관심 공연·내 일정·관극 기록을 회차와 이어 주는 동기화(UserDataSync)
 * 회차별 캐스트(cast)·커튼콜 표시는 홈에서 쓰지 않아서 비워 보내요. 취소된 회차 표시(cancelled)만 배지용으로 남겨요(약 2MB → 0.4MB).
 * ※ 홈에서 회차의 캐스트가 필요해지면 이 함수를 같이 고쳐야 해요. 공연 상세·오늘공연·마이페이지는 원래 데이터를 그대로 써요.
 */
export function showsForList(shows: Show[]): Show[] {
  return shows.map((s) => ({
    ...s,
    roles: s.roles.map((r) => ({ id: r.id, name: r.name, short: r.short, actors: r.actors.map((a) => ({ id: a.id, n: a.n })) })),
    sessions: s.sessions.map((x) => ({ id: x.id, date: x.date, time: x.time, cast: {}, curtain: false, timesale: false, ...(x.cancelled ? { cancelled: true } : {}) })),
  }));
}
