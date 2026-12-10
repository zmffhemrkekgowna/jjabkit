"use client";

/**
 * 관리자 저장 후 캐시해 둔 사용자 화면을 새로 만들게 해요(/api/revalidate). 실패해도 저장 자체에는 영향이 없어요.
 * 연달아 저장하면(회차 여러 개 입력 등) 마지막 저장 1.5초 뒤 한 번만 불러요 — 저장할 때마다 화면을
 * 새로 만들면 Vercel CPU를 그만큼 쓰기 때문이에요. 기다리는 중에 화면을 떠나면 바로 보내요.
 *
 * 범위(scope, 2026-12 Vercel CPU 절감):
 *  - { shows: [공연 id…] } : 그 공연 상세 + 공연 목록을 쓰는 화면(홈·오늘공연·마이페이지·백업)만 새로 만들어요.
 *    공연 하나를 고칠 때마다 공연 상세 85개를 전부 다시 만들지 않으려는 거예요.
 *    { shows: [] } : 공연 목록 화면만(새 공연 만들기 — 새 공연 상세는 아직 캐시가 없어서 다시 만들 필요가 없어요).
 *  - "all" : 사용자 화면 전체(공지·팝업·안내 문구·배우 이름 변경·엑셀 일괄 등록·백업 복구 등). 범위를 모르면 이걸로.
 *  기다리는 동안 여러 범위가 쌓이면 합쳐서 한 번에 보내요(하나라도 "all"이면 전체).
 */
export type RefreshScope = "all" | { shows: string[] };

let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let pendingAll = false;
let pendingLists = false;
const pendingShows = new Set<string>();
let hooked = false;
let afterSend: (() => void) | null = null;

/** 보낸 뒤 할 일(관리자 화면의 브라우저 캐시 비우기 등)을 등록해요. */
export function setAfterPublicRefresh(fn: (() => void) | null) { afterSend = fn; }

function send(keepalive = false): Promise<void> {
  pendingTimer = null;
  const body = JSON.stringify(pendingAll || (!pendingLists && pendingShows.size === 0) ? { all: true } : { shows: [...pendingShows] });
  pendingAll = false; pendingLists = false; pendingShows.clear();
  return fetch("/api/revalidate", { method: "POST", credentials: "same-origin", keepalive, headers: { "Content-Type": "application/json" }, body })
    .then(() => { try { afterSend?.(); } catch { /* 무시 */ } }, () => undefined);
}

export function refreshPublicPages(scope: RefreshScope = "all"): void {
  if (typeof window === "undefined") return;
  if (!hooked) {
    hooked = true;
    const flush = () => { if (pendingTimer) { clearTimeout(pendingTimer); void send(true); } };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  }
  if (scope === "all") pendingAll = true;
  else { pendingLists = true; scope.shows.forEach((id) => { if (id) pendingShows.add(id); }); }
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => { void send(); }, 1500);
}

/** 기다리는 갱신이 있으면 지금 바로 보내요(관리자 → 사용자 화면으로 이동할 때). 없으면 아무것도 안 해요. */
export async function flushPublicRefresh(): Promise<void> {
  if (!pendingTimer) return;
  clearTimeout(pendingTimer);
  await send();
}
