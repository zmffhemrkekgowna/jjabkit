"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchRecentChanges, type RecentChangeGroup } from "@/lib/recentChanges";
import { DOW, fromKey } from "@/lib/casting";
import { todayKST } from "@/lib/period";
import { kstDate } from "@/lib/fresh";

const FIRST = 3; // 공연마다 처음에 보여 주는 줄 수
const mmdd = (d: string) => d.slice(5).replace("-", ".");

/**
 * 소식 창 아래쪽의 '최근 캐스팅 변경'. 관리자 '캐스팅 변경 관리'에 등록한 것 중 오늘 이후 회차만 공연별로 묶어 보여 줘요.
 * 창을 열 때 브라우저가 직접 읽어요 — 모든 화면에 붙는 레이아웃에서 읽으면 변경 하나를 등록할 때마다
 * 공연 상세까지 전부 새로 만들어야 해서(Vercel CPU) 그렇게 하지 않아요.
 */
export default function RecentCastChanges({ onNavigate }: { onNavigate: () => void }) {
  const [groups, setGroups] = useState<RecentChangeGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<Set<string>>(new Set());

  useEffect(() => {
    let off = false;
    (async () => {
      try { const g = await fetchRecentChanges(createClient(), todayKST()); if (!off) setGroups(g); }
      catch { if (!off) setFailed(true); }
    })();
    return () => { off = true; };
  }, []);

  if (groups && groups.length === 0) return null; // 앞으로 바뀔 회차가 없으면 칸 자체를 숨겨요
  return (
    <section aria-labelledby="recent-changes-title" className="mt-5">
      <h3 id="recent-changes-title" className="text-sm font-bold">최근 캐스팅 변경</h3>
      {!groups ? (
        <p role="status" className="py-3 text-sm text-mute">{failed ? "캐스팅 변경을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." : "불러오는 중..."}</p>
      ) : (
        <ul className="mt-1 divide-y divide-line">
          {groups.map((g) => {
            const rest = more.has(g.showId) ? 0 : g.items.length - FIRST;
            return (
              <li key={g.showId} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/shows/${g.showId}`} onClick={onNavigate} className="inline-flex min-h-[36px] min-w-0 items-center gap-0.5 text-sm font-bold hover:text-brand">
                    <span className="min-w-0 break-words">{g.title}</span><ChevronRight size={14} aria-hidden className="shrink-0 text-mute" />
                  </Link>
                  <span className="shrink-0 text-xs tabular-nums text-mute">{mmdd(kstDate(g.registered))} 등록</span>
                </div>
                <ul className="space-y-1 text-[13px]">
                  {(rest > 0 ? g.items.slice(0, FIRST) : g.items).map((c) => (
                    <li key={c.id} className="flex gap-2">
                      <span className="w-[6.75rem] shrink-0 tabular-nums text-mute">{mmdd(c.date)} ({DOW[fromKey(c.date).getDay()]}) {c.time}</span>
                      <span className="min-w-0 break-words">{c.role && <span className="text-mute">{c.role} </span>}<s className="text-mute">{c.from}</s> → <b className="font-bold text-brand">{c.to}</b></span>
                    </li>
                  ))}
                </ul>
                {rest > 0 && (
                  <button onClick={() => setMore((m) => new Set(m).add(g.showId))} aria-label={`${g.title} 캐스팅 변경 ${rest}건 더 보기`}
                    className="min-h-[36px] text-xs font-medium text-brand underline-offset-2 hover:underline">{rest}건 더 보기</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
