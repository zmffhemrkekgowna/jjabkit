"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import type { Show } from "@/types/show";
import type { Notice } from "@/types/notice";
import type { EventItem } from "@/types/event";
import type { Popup } from "@/types/popup";
import { createClient } from "@/lib/supabase/client";
import { ghost } from "./shared";
import { confirmDiscard, useBeforeUnloadGuard, useDirtyLabels } from "./dirty";
import ShowsAdmin from "./ShowsAdmin";
import PopupsAdmin from "./PopupsAdmin";
import NoticesAdmin, { type NoticeDraft } from "./NoticesAdmin";
import BackupPanel from "./BackupPanel";
import ImportAdmin from "./ImportAdmin";
import StatsAdmin from "./StatsAdmin";
import PagesAdmin from "./PagesAdmin";
import ToastHost from "./ToastHost";
import type { CustomPage, PageSlug, SitePage } from "@/types/page";
import CastChangesAdmin from "./CastChangesAdmin";
import SessionCancelAdmin from "./SessionCancelAdmin";
import ActorRenameAdmin from "./ActorRenameAdmin";
import CastGate from "./CastGate";
import type { Tab } from "@/lib/adminTabs";

export type { Tab };
// 2026-12-11: 가장 많이 쓰는 엑셀 붙여넣기를 첫 탭(처음 열리는 탭)으로.
const TABS: [Tab, string][] = [["import", "엑셀 붙여넣기"], ["shows", "공연 관리"], ["casting", "캐스팅 변경"], ["cancel", "공연 취소 관리"], ["actors", "배우 이름 변경"], ["popups", "팝업 광고"], ["notices", "소식·공지"], ["pages", "안내 페이지"], ["backup", "백업·복구"], ["stats", "방문자 통계"]];

export default function AdminPanel({ shows, notices, events, popups, pages, customPages = [], initialTab = "import" }: { shows: Show[]; notices: Notice[]; events: EventItem[]; popups: Popup[]; pages: Record<PageSlug, SitePage & { custom: boolean }>; customPages?: CustomPage[]; initialTab?: Tab }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [draft, setDraft] = useState<NoticeDraft | null>(null);

  useBeforeUnloadGuard();
  const dirtyLabels = useDirtyLabels();
  const goTab = (t: Tab) => { if (t === tab || confirmDiscard()) setTab(t); };
  const logout = async () => {
    if (!confirmDiscard()) return; await createClient().auth.signOut(); router.replace("/admin/login"); router.refresh(); };
  const writeNotice = (s: Show) => {
    if (!confirmDiscard()) return;
    setDraft({ nonce: Date.now(), kind: "new_show", showId: s.id, title: `${s.title} 신규 공연 소식` });
    setTab("notices");
  };

  return (
    <div className={`mx-auto ${tab === "import" ? "max-w-6xl" : "max-w-3xl"} space-y-4 px-4 pb-12 pt-4`}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-xl font-bold">관리자</h1>
        <button onClick={logout} className={ghost}><LogOut size={14} aria-hidden />로그아웃</button>
      </div>
      <nav role="tablist" aria-label="관리 메뉴" className="grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-4">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => goTab(id)}
            className={`flex min-h-[44px] min-w-0 items-center justify-center break-keep border-b-2 px-2 py-2.5 text-center text-sm font-bold leading-tight [overflow-wrap:anywhere] ${tab === id ? "border-brand text-brand" : "border-line text-mute hover:text-ink"}`}>
            {label}
          </button>
        ))}
      </nav>
      {dirtyLabels && <p data-testid="dirty-banner" role="note" className="rounded-lg border border-brand bg-hit px-3 py-2 text-xs font-medium text-brand">저장하지 않은 입력이 있어요: {dirtyLabels}. 버튼을 눌러 저장하기 전에는 반영되지 않아요.</p>}
      {tab === "shows" && <ShowsAdmin shows={shows} events={events} onWriteNotice={writeNotice} onOpenImport={() => goTab("import")} />}
      {tab === "import" && <ImportAdmin shows={shows} events={events} />}
      {tab === "casting" && <CastGate><CastChangesAdmin shows={shows} /></CastGate>}
      {tab === "cancel" && <SessionCancelAdmin shows={shows} />}
      {tab === "actors" && <CastGate><ActorRenameAdmin shows={shows} /></CastGate>}
      {tab === "popups" && <PopupsAdmin popups={popups} />}
      {tab === "notices" && <NoticesAdmin notices={notices} shows={shows} draft={draft} />}
      {tab === "pages" && <PagesAdmin pages={pages} customPages={customPages} />}
      {tab === "backup" && <CastGate><BackupPanel shows={shows} events={events} /></CastGate>}
      {tab === "stats" && <StatsAdmin />}
      <ToastHost />
    </div>
  );
}
