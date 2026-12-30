"use client";

import { RefreshCw } from "lucide-react";
import type { Show } from "@/types/show";
import { kstDate } from "@/lib/fresh";
import { useTodayKST } from "@/lib/useToday";

/**
 * 공연 상세 위쪽의 '최근 업데이트 12.21 · 캐스팅 변경 4회차' 한 줄.
 * 일정 수정 기록이 없는 공연은 처음 등록한 날짜를 보여 줘요. 캐스팅 변경은 오늘 이후 회차만 세요.
 * serverToday: 캐시된 화면을 만든 날짜. 첫 렌더를 서버와 똑같이 맞추고, 열린 뒤 오늘 날짜로 바로잡아요.
 */
export default function ShowUpdated({ show, serverToday }: { show: Show; serverToday: string }) {
  const today = useTodayKST(serverToday);
  const updated = kstDate(show.schedUpdated), created = kstDate(show.created);
  const day = updated || created;
  if (!day) return null;
  const text = (day.slice(0, 4) === today.slice(0, 4) ? day.slice(5) : day).replace(/-/g, ".");
  const n = show.sessions.filter((s) => s.changes && !s.cancelled && s.date >= today).length;
  return (
    <li className="flex items-center gap-1.5"><RefreshCw size={14} aria-hidden /><span>{updated ? "최근 업데이트" : "등록"} {text}{n > 0 && ` · 캐스팅 변경 ${n}회차`}</span></li>
  );
}
