"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Show } from "@/types/show";
import type { Notice } from "@/types/notice";
import type { EventItem } from "@/types/event";
import type { Popup } from "@/types/popup";
import type { CustomPage, PageSlug, SitePage } from "@/types/page";
import { TAB_IDS, type Tab } from "@/lib/adminTabs";
import { createClient } from "@/lib/supabase/client";
import { fetchShows, fetchShowsLite } from "@/lib/db/shows";
import { fetchNoticesSafe } from "@/lib/db/notices";
import { fetchEventsSafe } from "@/lib/db/events";
import { fetchPopupsSafe } from "@/lib/db/popups";
import { fetchSitePagesSafe } from "@/lib/db/pages";
import { LoadingScreen } from "@/components/ui/Loading";
import AdminPanel from "./AdminPanel";
import { AdminCastContext, AdminReloadContext } from "./reload";

/**
 * 관리자 화면 데이터는 브라우저가 Supabase에서 직접 불러와요(Vercel 서버 CPU를 쓰지 않아요).
 * 예전엔 저장할 때마다 서버가 전체 공연·회차·캐스트를 다시 읽고 관리자 화면 전체를 새로 만들었는데(router.refresh),
 * 회차를 많이 입력할수록 Vercel 사용량이 크게 늘었어요. 이제 저장 후에는 브라우저가 데이터만 다시 읽어요.
 * 읽기 권한은 예전과 같아요(관리자 로그인 세션 + DB의 RLS).
 */
interface AdminDataState {
  shows: Show[]; notices: Notice[]; events: EventItem[]; popups: Popup[];
  pages: Record<PageSlug, SitePage & { custom: boolean }>; customPages: CustomPage[];
}


type Rest = Omit<AdminDataState, "shows">;
type Db = ReturnType<typeof createClient>;

async function loadRest(db: Db): Promise<Rest> {
  const [notices, events, popups, pages] = await Promise.all([fetchNoticesSafe(db), fetchEventsSafe(db), fetchPopupsSafe(db), fetchSitePagesSafe(db)]);
  return { notices, events, popups, pages: pages.builtin, customPages: pages.custom };
}

/**
 * 2026-12-11: 처음 들어올 때는 회차별 캐스팅(약 2MB) 없이 가벼운 공연 데이터(fetchShowsLite)로 화면을 먼저 띄우고,
 * 캐스팅 포함 전체(fetchShows)는 같은 때 따로 받아 오면 바꿔 끼워요. 캐스팅이 필요한 곳은 castReady를 기다려요(CastGate).
 * 저장 후 다시 읽기(reload)는 예전처럼 전체를 받아요 — 화면은 그동안 그대로 보여요.
 */
/** 주소의 ?tab= 을 브라우저에서 읽어요(예: 마이페이지의 '관리자 백업 화면으로' = ?tab=backup). 없거나 모르는 값이면 엑셀 붙여넣기. */
function tabFromUrl(): Tab {
  if (typeof window === "undefined") return "import";
  const t = new URLSearchParams(window.location.search).get("tab");
  return TAB_IDS.find((x) => x === t) ?? "import";
}

export default function AdminData({ initialTab }: { initialTab?: Tab }) {
  const [data, setData] = useState<AdminDataState | null>(null);
  const [error, setError] = useState("");
  const [castReady, setCastReady] = useState(false);
  const [castError, setCastError] = useState("");
  const seq = useRef(0); // 여러 번 연달아 다시 읽을 때 가장 마지막 결과만 써요

  /** 전체(캐스팅 포함) 다시 읽기. 저장 성공 후·캐스팅 다시 시도에 써요. */
  const reload = useCallback(async () => {
    const my = ++seq.current;
    try {
      const db = createClient();
      const [shows, rest] = await Promise.all([fetchShows(db), loadRest(db)]);
      if (my === seq.current) { setData({ shows, ...rest }); setCastReady(true); setCastError(""); setError(""); }
    } catch (e) {
      if (my !== seq.current) return;
      const m = e instanceof Error ? e.message : String(e);
      setError(m); setCastError(m);
    }
  }, []);

  /** 처음 들어올 때: 가벼운 데이터로 먼저 띄우고, 캐스팅 포함 전체는 같이 출발시켜 오면 바꿔 끼워요. */
  const firstLoad = useCallback(async () => {
    const my = ++seq.current;
    const db = createClient();
    let fullDone = false;
    const full = fetchShows(db).then(
      (shows) => {
        if (my !== seq.current) return;
        fullDone = true;
        setData((d) => (d ? { ...d, shows } : d)); // 가벼운 데이터가 아직이면 아래에서 이 결과를 써요
        setCastReady(true); setCastError("");
        return shows;
      },
      (e) => { if (my === seq.current) setCastError(e instanceof Error ? e.message : String(e)); return null; },
    );
    try {
      const [lite, rest] = await Promise.all([fetchShowsLite(db), loadRest(db)]);
      if (my !== seq.current) return;
      if (fullDone) { const shows = await full; if (shows && my === seq.current) setData({ shows, ...rest }); }
      else setData({ shows: lite, ...rest });
      setError("");
    } catch (e) {
      if (my === seq.current) setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => { void firstLoad(); }, [firstLoad]);

  const retryCast = useCallback(() => { setCastError(""); void reload(); }, [reload]);
  const cast = useMemo(() => ({ ready: castReady, error: castReady ? "" : castError, retry: retryCast }), [castReady, castError, retryCast]);

  if (!data) {
    if (error) return (
      <main className="mx-auto max-w-3xl space-y-3 px-4 py-10 text-center">
        <p className="text-sm text-mute">관리자 데이터를 불러오지 못했어요. ({error.slice(0, 120)})</p>
        <button onClick={() => { setError(""); void firstLoad(); }} className="inline-flex min-h-[44px] items-center rounded-lg border border-brand px-4 text-sm font-bold text-brand">다시 시도</button>
      </main>
    );
    return <main aria-busy="true" className="mx-auto max-w-3xl px-4"><LoadingScreen slowHint /></main>;
  }
  return (
    <AdminReloadContext.Provider value={reload}>
      <AdminCastContext.Provider value={cast}>
        <AdminPanel {...data} initialTab={initialTab ?? tabFromUrl()} />
      </AdminCastContext.Provider>
    </AdminReloadContext.Provider>
  );
}
