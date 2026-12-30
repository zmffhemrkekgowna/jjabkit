"use client";

import type { Show } from "@/types/show";
import { fmtDate, fromKey } from "@/lib/casting";
import { upcomingCancelled } from "@/lib/cancelled";
import { useTodayKST } from "@/lib/useToday";

const FIRST = 5;

/**
 * 공연 상세 위쪽의 '취소된 회차' 안내. 오늘 이후 취소 회차가 있을 때만 보여요(지난 취소 회차는 달력에 남아요).
 * serverToday: 캐시된 화면을 만든 날짜. 첫 렌더를 서버와 똑같이 맞추고, 열린 뒤 오늘 날짜로 바로잡아요.
 */
export default function CancelledSessions({ show, serverToday }: { show: Show; serverToday: string }) {
  const list = upcomingCancelled(show, useTodayKST(serverToday));
  if (list.length === 0) return null;
  return (
    <section aria-label="취소된 회차 안내" data-testid="cancel-notice" className="jjk-cancel-box mx-4 mb-4 rounded-xl px-4 py-3">
      <p className="jjk-cancel-text text-sm font-bold">취소된 회차가 있어요</p>
      <ul className="mt-1 space-y-1 text-sm text-ink">
        {list.slice(0, FIRST).map((s) => (
          <li key={s.id}>
            <span className="font-bold tabular-nums">{fmtDate(fromKey(s.date))} {s.time}</span>
            {s.cancelNote && <span className="block whitespace-pre-wrap break-words leading-relaxed">{s.cancelNote}</span>}
          </li>
        ))}
      </ul>
      {list.length > FIRST && <p className="mt-1 text-xs text-mute">외 {list.length - FIRST}회차는 달력에서 볼 수 있어요.</p>}
    </section>
  );
}
