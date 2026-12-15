import type { Metadata } from "next";
import TodayView from "@/components/TodayView";
import { fetchShowsWithChanges } from "@/lib/db/shows";
import { fetchEventsSafe } from "@/lib/db/events";
import { readPublic } from "@/lib/supabase/public";
import { todayKST } from "@/lib/period";
import { shiftDate } from "@/lib/today";
import { usableEvent } from "@/lib/eventScope";

/** 오늘 기준 이 날수보다 지난 회차는 빼고 보내요(화면을 만드는 Vercel CPU·전송량 절감, 2026-12 사용자 결정). */
const PAST_DAYS = 7;

// 캐시해 두고 재사용해요. 관리자가 저장하면 바로 새로 만들어요. 날짜는 화면(브라우저)이 한국 시간 기준으로 다시 맞춰요(useTodayKST).
export const revalidate = 21600; // 6시간. 날짜가 바뀌는 화면이라 다른 화면(하루)보다 짧게 둬요
export const metadata: Metadata = { title: "오늘의 공연 · JJabKit", alternates: { canonical: "/today" } }; // ?d=날짜 주소도 /today로 모아요

export default async function TodayPage() {
  const today = todayKST();
  const since = shiftDate(today, -PAST_DAYS);
  const shows = (await readPublic(fetchShowsWithChanges, []))
    .map((s) => ({ ...s, sessions: s.sessions.filter((x) => x.date >= since) }))
    .filter((s) => s.sessions.length > 0);
  // 이벤트는 덧붙여 보여 주는 정보예요. 불러오지 못해도 공연·캐스트 화면은 그대로 떠야 해요.
  const events = await readPublic(fetchEventsSafe, []).then((l) => l.filter(usableEvent)).catch(() => []);
  return <TodayView shows={shows} events={events} serverToday={today} since={since} />;
}
