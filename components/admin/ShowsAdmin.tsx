"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, ChevronRight, ClipboardPaste, Eye, Plus, Search, Trash2 } from "lucide-react";
import type { Show } from "@/types/show";
import { statusOf } from "@/lib/status";
import { coverageOf, kstDate, md, type Coverage } from "@/lib/fresh";
import { useTodayKST } from "@/lib/useToday";
import { StatusTag } from "../ui/Tags";
import type { EventItem } from "@/types/event";
import { CastWait } from "./CastGate";
import { useAdminCast } from "./reload";
import { createShow, deleteShowBundle, restoreNote, restoreShowBundle, type ShowBundle } from "@/lib/db/shows";
import { confirmDiscard } from "./dirty";
import { btn, ghost, inp, useAdminRun } from "./shared";
import ShowForm from "./ShowForm";
import RolesEditor from "./RolesEditor";
import ConcertCastEditor from "./ConcertCastEditor";
import SessionsEditor from "./SessionsEditor";
import ShowEventsEditor from "./ShowEventsEditor";

/** 공연 종류 탭. '종료'는 장르와 상관없는 독립 필터예요: 종료일이 지난 공연이면 뮤지컬·연극·콘서트 모두 나와요. */
/** 공연 목록 탭: 공연 상태로 나눠요(2026-12 사용자 요청 — 예전 전체·뮤지컬·연극·콘서트·종료 탭을 대체). 처음엔 '공연 중'. */
type StatusFilter = "running" | "upcoming" | "ended";
const STATUS_TABS: [StatusFilter, string][] = [["running", "공연 중"], ["upcoming", "개막 예정"], ["ended", "종료"]];
/** 날짜를 아직 안 넣은 공연(새로 만든 공연 등, 상태 없음)은 '개막 예정' 탭에 같이 보여요. */
const tabOf = (x: Show, today: string): StatusFilter => statusOf(x, today) ?? "upcoming";

/** 업로드 현황 표시. 테두리 색만 써서 라이트·다크 모두 읽혀요. */
const COV: Record<Exclude<Coverage, "unknown">, [string, string]> = {
  part: ["덜 올림", "border-[#D97706] text-[#D97706]"],
  done: ["완료", "border-line text-mute"],
  none: ["회차 없음", "border-[#DC2626] text-[#DC2626]"],
};

/** 관리자 목록 둘째 줄: 등록일 · 일정 수정일 · 마지막 회차 / 종료일 + 현황 */
function UploadLine({ show }: { show: Show }) {
  const { last, state } = coverageOf(show);
  const created = kstDate(show.created), upd = kstDate(show.schedUpdated);
  const dot = <span aria-hidden className="opacity-50">·</span>;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-mute">
      <span>등록 {created ? md(created) : "–"}</span>{dot}
      <span>일정 수정 {upd ? md(upd) : "–"}</span>{dot}
      <span>{last ? `회차 ${md(last)}까지` : ""}{last && show.end ? " / " : ""}{show.end ? `종료 ${md(show.end)}` : last ? "" : "종료일 없음"}</span>
      {state !== "unknown" && <span className={`rounded-full border px-1.5 py-px text-[11px] font-bold ${COV[state][1]}`}>{COV[state][0]}</span>}
    </span>
  );
}
/** 덜 올린 공연: 회차가 없거나 마지막 회차가 종료일보다 앞이고, 아직 종료되지 않은 공연 */
const lacking = (x: Show, today: string) => { const st = coverageOf(x).state; return (st === "part" || st === "none") && statusOf(x, today) !== "ended"; };

export default function ShowsAdmin({ shows, events, onWriteNotice, onOpenImport }: { shows: Show[]; events: EventItem[]; onWriteNotice: (show: Show) => void; onOpenImport?: () => void }) {
  // aid가 없으면 공연 목록, 있으면 그 공연의 상세 관리 화면이에요.
  const today = useTodayKST();
  const castReady = useAdminCast().ready;
  const [aid, setAid] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<StatusFilter>("running");
  const [lack, setLack] = useState(false);
  // 사용자 화면 갱신 범위: 공연을 열어 둔 상태의 저장(정보·배역·회차·이벤트·삭제)은 그 공연 상세 + 공연 목록 화면만,
  // 목록에서 새 공연 만들기는 공연 목록 화면만(lib/publicRefresh.ts). Vercel CPU 절감.
  const { run, msg, setMsg } = useAdminRun(() => ({ shows: aid ? [aid] : [] }));
  const show = aid ? shows.find((s) => s.id === aid) : undefined; // 삭제 등으로 사라지면 자동으로 목록으로 돌아가요
  const evOf = (id: string) => events.filter((e) => e.showId === id);
  const go = (id: string | null) => { setAid(id); setMsg(""); setAsk(false); if (typeof window !== "undefined") window.scrollTo(0, 0); };
  const pick = (id: string | null) => { if (confirmDiscard()) go(id); };
  const leave = () => go(null); // 공연을 지운 뒤에는 묻지 않고 목록으로

  const addShow = () => run(async (c) => { pick(await createShow(c)); }, "새 공연을 만들었어요. 아래에서 정보를 채워 주세요.");

  if (!show) {
    // 상태 탭(공연 중·개막 예정·종료). 검색어가 있으면 탭과 상관없이 모든 공연에서 찾아요(사용자 공연 목록과 같은 방식).
    // 종료는 종료일이 오늘보다 이전인 공연이에요(종료일이 오늘이면 아직 공연 중).
    const needle = q.trim().toLowerCase();
    const countOf = (t: StatusFilter) => shows.filter((x) => tabOf(x, today) === t).length;
    const base = shows.filter((x) => (needle ? (x.title || "(제목 없음)").toLowerCase().includes(needle) : tabOf(x, today) === tab));
    // '일정 덜 올린 공연만 보기'는 탭과 상관없이 덜 올린 공연 전체(공연 중 + 개막 예정)를 보여 줘요(검색어가 있으면 그 안에서).
    const lackPool = shows.filter((x) => lacking(x, today) && (!needle || (x.title || "(제목 없음)").toLowerCase().includes(needle)));
    const lackN = lackPool.length;
    const shown = lack ? lackPool : base;
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold">공연 관리</h2>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenImport && <button onClick={onOpenImport} className={ghost} data-testid="open-import"><ClipboardPaste size={14} aria-hidden />엑셀 붙여넣기</button>}
            <button onClick={addShow} className={btn}><Plus size={14} aria-hidden />새 공연</button>
          </div>
        </div>
        <p aria-live="polite" className="text-sm text-brand empty:hidden">{msg}</p>
        {shows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line py-10 text-center text-sm text-mute">등록된 공연이 없어요. &lsquo;새 공연&rsquo;으로 첫 공연을 만들어 보세요.</p>
        ) : (
          <>
            <div className="relative">
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="공연명을 검색하세요." aria-label="공연명 검색" className={`${inp} pr-10`} />
              <Search size={16} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mute" />
            </div>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 overflow-x-auto">
                <div className="inline-flex gap-0.5 whitespace-nowrap rounded-lg border border-line p-0.5" role="group" aria-label="공연 상태 필터">
                  {STATUS_TABS.map(([v, label]) => {
                    const on = !needle && !lack && tab === v;
                    return (
                      <button key={v} aria-pressed={on} onClick={() => { setTab(v); setQ(""); setLack(false); }}
                        className={`shrink-0 rounded-md px-3 py-1.5 text-sm ${on ? "bg-ink text-bg" : "text-mute"}`}>{label} <span className="tabular-nums opacity-70">{countOf(v)}</span></button>
                    );
                  })}
                </div>
              </div>
              <span className="shrink-0 text-xs text-mute">{needle || lack ? `${shown.length} / ${shows.length}개` : `공연 ${shows.length}개 중 ${shown.length}개`}</span>
            </div>
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line bg-card px-3 text-sm">
              <input type="checkbox" checked={lack} onChange={(e) => setLack(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
              일정 덜 올린 공연만 보기 <b className="text-[#D97706]">{lackN}</b>
            </label>
            {shown.length === 0 ? (
              <p role="status" className="rounded-xl border border-dashed border-line py-10 text-center text-sm text-mute">{lack ? "일정을 덜 올린 공연이 없어요." : needle ? "검색 결과가 없습니다." : `${STATUS_TABS.find(([v]) => v === tab)?.[1]} 공연이 없어요.`}</p>
            ) : (
              <ul aria-label="공연 목록" className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {shown.map((x) => (
                  <li key={x.id}>
                    <button onClick={() => pick(x.id)} aria-label={`${x.title || "(제목 없음)"} 관리`} className="block w-full px-4 py-3 text-left hover:bg-hit">
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate font-medium">{x.title || "(제목 없음)"}</span>
                        <span className="shrink-0 text-xs text-mute">{x.genre}</span>
                        <StatusTag status={statusOf(x, today)} cancelled={!!x.cancelFrom} className="shrink-0" />
                        <ChevronRight size={16} aria-hidden className="shrink-0 text-mute" />
                      </span>
                      <UploadLine show={x} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    );
  }

  // 공연 편집(회차·캐스팅·삭제 되돌리기)은 회차별 캐스팅이 있어야 해서, 다 받을 때까지 기다려요(목록은 가벼운 데이터로 충분).
  if (!castReady) return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => pick(null)} className={ghost}><ArrowLeft size={14} aria-hidden />공연 목록</button>
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{show.title || "(제목 없음)"}</h2>
      </div>
      <CastWait />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => pick(null)} className={ghost}><ArrowLeft size={14} aria-hidden />공연 목록</button>
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{show.title || "(제목 없음)"}</h2>
      </div>
      <p className="text-xs text-mute">여기서 고친 내용은 DB에 저장되고, 사용자 화면(목록·달력)에 바로 반영돼요. 관리자 계정만 저장할 수 있어요.</p>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/shows/${show.id}`} className={btn}><Eye size={14} aria-hidden />사용자 화면에서 보기</Link>
        <button onClick={() => onWriteNotice(show)} className={ghost}><Bell size={14} aria-hidden />이 공연 소식 쓰기</button>
        {ask ? (
          <>
            <span className="text-sm">이 공연과 회차를 모두 삭제할까요?</span>
            <button onClick={() => {
              let bundle: ShowBundle | null = null; // DB가 지우기 직전 내용을 돌려줘요(배역·배우·회차·캐스팅·이벤트 포함)
              return run(async (c) => { bundle = await deleteShowBundle(c, show.id); }, "공연을 삭제했어요.",
                () => run(async (c) => (bundle ? restoreShowBundle(c, bundle) : null), (r) => `삭제한 공연을 되살렸어요. ${restoreNote(r)}`.trim())).then(() => leave());
            }} className={btn}>확인</button>
            <button onClick={() => setAsk(false)} className={ghost}>취소</button>
          </>
        ) : (
          <button onClick={() => setAsk(true)} className={ghost}><Trash2 size={14} aria-hidden />공연 삭제</button>
        )}
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-brand">{msg}</p>

      {/* key를 공연 id로 두어 공연을 바꾸면 입력 상태가 초기화돼요 */}
      <ShowForm key={`f-${show.id}`} show={show} run={run} />
      <ShowEventsEditor key={`e-${show.id}`} show={show} events={evOf(show.id)} run={run} />
      {show.genre === "콘서트" ? <ConcertCastEditor key={`r-${show.id}`} show={show} run={run} /> : <RolesEditor key={`r-${show.id}`} show={show} run={run} />}
      <SessionsEditor key={`s-${show.id}`} show={show} events={evOf(show.id)} run={run} notify={setMsg} />
    </div>
  );
}
