"use client";

import { useEffect } from "react";
import type { Show } from "@/types/show";
import { useMySched } from "@/lib/mySched";
import { useWatched } from "@/lib/watched";
import { useNowKST } from "@/lib/useToday";
import { autoTargets, readAutoSkip, useAutoSkip } from "@/lib/autoWatched";

/**
 * 화면에 보이지 않는 컴포넌트. 마이페이지를 열 때(새로고침·재접속 포함) 내 일정 중 공연이 끝난 회차를 관극 완료로 기록하고,
 * 내 일정에서 빠진 회차의 자동 기록은 지워요. 같은 회차는 한 번만 기록돼요(이미 있으면 건너뜀).
 * shows는 Supabase에서 읽은 전체 공연 데이터(회차 날짜·시간·러닝타임·캐스트)예요.
 */
export default function AutoWatched({ shows }: { shows: Show[] }) {
  const mine = useMySched();
  const { applyAuto } = useWatched();
  const { skip } = useAutoSkip();
  const now = useNowKST();
  useEffect(() => {
    // 내 일정을 아직 못 읽었거나 공연 데이터를 못 받았으면(DB 점검 등) 아무것도 바꾸지 않아요.
    if (!mine.ready || shows.length === 0) return;
    // 취소된 회차는 빼고 넘겨요 — 취소가 뒤늦게 등록돼 이미 자동 완료된 회차가 있으면 그 자동 기록도 지워져요(직접 표시한 기록은 그대로).
    const off = new Set(shows.flatMap((s) => (s.cancelFrom ? s.sessions.filter((x) => x.cancelled).map((x) => x.id) : [])));
    const keep = off.size ? new Set([...mine.ids].filter((id) => !off.has(id))) : mine.ids;
    applyAuto(autoTargets(shows, mine.ids, readAutoSkip(), now), keep);
  }, [mine.ready, mine.ids, shows, now, skip, applyAuto]);
  return null;
}
