"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarClock, CalendarHeart, House, UserRound, UserRoundSearch } from "lucide-react";

export type MyTab = "show" | "actor" | "fsched" | "sched" | "stats";
/** 마이페이지 탭: 관심 공연 / 관심 배우 / 관심 배우 일정(fsched) / 내 일정(sched) / 통계(stats, 기본).
 *  탭 지정 없이 /my로 오면(하단·상단 마이페이지 버튼) 통계가 먼저 보여요(내 일정·배우 일정은 하단 메뉴가 따로 있어서, 2026-12). */
export const myTabOf = (v: string | null | undefined): MyTab => (v === "show" || v === "actor" || v === "sched" || v === "fsched" ? v : "stats");

/**
 * 내일정·배우일정은 새 화면이 아니라 마이페이지의 해당 탭(?tab=)으로 바로 가는 메뉴예요.
 * 마이페이지 버튼은 탭 지정 없이 /my로 가요(통계 탭이 먼저 보여요).
 * 데이터 백업(/backup)은 하단 메뉴에서 빠지고 마이페이지 상단 '데이터 백업' 버튼으로 들어가요(주소·기능은 그대로).
 */
const ITEMS = [
  { id: "home", label: "홈", href: "/", Icon: House },
  { id: "today", label: "오늘공연", href: "/today", Icon: CalendarClock },
  { id: "sched", label: "내일정", href: "/my?tab=sched", Icon: CalendarHeart },
  { id: "fsched", label: "배우일정", href: "/my?tab=fsched", Icon: UserRoundSearch },
  { id: "my", label: "마이페이지", href: "/my", Icon: UserRound },
] as const;

/** 지금 화면에 해당하는 메뉴. 마이페이지에서는 주소의 탭이 내 일정·배우 일정이면 그 메뉴, 나머지(탭 없음 포함)는 마이페이지 */
function activeOf(path: string, tab: string | null): string {
  if (path === "/" || path.startsWith("/shows")) return "home";
  if (path.startsWith("/today")) return "today";
  if (path.startsWith("/my")) return tab === "sched" ? "sched" : tab === "fsched" ? "fsched" : "my";
  if (path.startsWith("/backup")) return "my"; // 데이터 백업은 마이페이지에서 들어가는 화면
  return "";
}

function NavBar({ tab }: { tab: string | null }) {
  const path = usePathname() ?? "";
  if (path.startsWith("/admin")) return null; // 관리자 화면은 자체 탭이 있어요
  const active = activeOf(path, tab);
  return (
    <nav aria-label="하단 메뉴" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <ul className="mx-auto grid max-w-3xl grid-cols-5">
        {ITEMS.map(({ id, label, href, Icon }) => {
          const on = active === id;
          return (
            <li key={id}>
              <Link href={href} aria-current={on ? "page" : undefined}
                className={`flex h-14 flex-col items-center justify-center gap-1 text-[11px] leading-none ${on ? "font-bold text-brand" : "text-mute hover:text-brand"}`}>
                <Icon size={20} aria-hidden strokeWidth={on ? 2.4 : 1.8} />
                <span className="whitespace-nowrap">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 주소의 ?tab= 을 읽어 표시해요. 마이페이지 안에서 탭을 바꿔도(주소만 바뀜) 하단 메뉴 표시가 따라가요. */
function NavWithTab() {
  return <NavBar tab={useSearchParams().get("tab")} />;
}

/** 화면 맨 아래 고정 메뉴. 홈 / 오늘공연 / 내일정 / 배우일정 / 마이페이지. */
export default function BottomNav() {
  // useSearchParams는 Suspense 안에서 써야 다른 화면의 캐시(정적 생성)가 깨지지 않아요. 그동안은 탭 없이 같은 메뉴를 보여줘요.
  return (
    <Suspense fallback={<NavBar tab={null} />}>
      <NavWithTab />
    </Suspense>
  );
}
