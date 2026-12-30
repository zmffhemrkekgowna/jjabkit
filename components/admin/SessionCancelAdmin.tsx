"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Session, Show } from "@/types/show";
import { DOW, fromKey, period } from "@/lib/casting";
import { castNames } from "@/lib/today";
import { statusOf } from "@/lib/status";
import { useTodayKST } from "@/lib/useToday";
import { CANCEL_NOTE_MAX, saveSessionCancel } from "@/lib/db/sessionCancel";
import { CancelTag, StatusTag } from "../ui/Tags";
import { confirmDiscard, useDirty } from "./dirty";
import { Fld, Sec, btn, ghost, inp, useAdminRun } from "./shared";

type Filter = "all" | "cancelled" | "normal";
const FILTERS: [Filter, string][] = [["all", "전체"], ["cancelled", "취소"], ["normal", "정상"]];
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
const dayLabel = (k: string) => `${k.slice(2).replace(/-/g, ".")} (${DOW[fromKey(k).getDay()]})`;
const byTime = (a: Session, b: Session) => (a.date + a.time).localeCompare(b.date + b.time);

/** 회차 하나의 취소 처리·사유 수정 입력 칸. 저장을 눌러야만 반영돼요. */
function CancelForm({ s, busy, onSave, onClose }: { s: Session; busy: boolean; onSave: (note: string) => void; onClose: () => void }) {
  const init = s.cancelNote ?? "";
  const [note, setNote] = useState(init);
  useDirty(`cancel-${s.id}`, "회차 취소 입력", note !== init);
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-line bg-bg p-3" data-testid="cancel-form">
      <p className="text-sm"><b className="tabular-nums">{dayLabel(s.date)} {s.time}</b> {s.cancelled ? "취소 사유를 고쳐요." : "이 회차만 취소돼요. 다른 회차는 그대로예요."}</p>
      <Fld label="취소 사유·공지 (선택, 사용자 화면에 그대로 보여요)">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={CANCEL_NOTE_MAX} className={inp} placeholder="예) 극장 사정으로 이 회차가 취소되었습니다." />
      </Fld>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => onSave(note)} disabled={busy} className={`${btn} min-h-[44px]`}>{s.cancelled ? "수정 저장" : "이 회차 취소 저장"}</button>
        <button onClick={onClose} disabled={busy} className={ghost}>닫기</button>
      </div>
    </div>
  );
}

/**
 * 공연 취소 관리(DB 0023). 공연을 고르고 그중 취소된 '회차'만 표시해요. 회차 삭제와는 별개라 캐스팅은 그대로 남고, 해제하면 원래대로 돌아가요.
 * 공연을 고르기 전에는 모든 공연의 취소 회차를 모아 보여 줘요.
 */
export default function SessionCancelAdmin({ shows }: { shows: Show[] }) {
  const { db, run } = useAdminRun();
  const today = useTodayKST();
  const [q, setQ] = useState("");
  const [showId, setShowId] = useState("");
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 공연 중 → 개막 예정 → 종료 순, 같은 상태는 이름순
  const found = useMemo(() => {
    const k = norm(q);
    if (!k) return [];
    const rank = (s: Show) => { const st = statusOf(s, today); return st === "running" ? 0 : st === "ended" ? 2 : 1; };
    return shows.filter((s) => norm(s.title).includes(k)).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "ko"));
  }, [shows, q, today]);
  const show = shows.find((s) => s.id === showId);
  const months = useMemo(() => [...new Set((show?.sessions ?? []).map((s) => s.date.slice(0, 7)))].sort(), [show]);
  const mi = months.indexOf(month);
  const inMonth = (show?.sessions ?? []).filter((s) => s.date.slice(0, 7) === month).sort(byTime);
  const inFilter = (s: Session, f: Filter) => f === "all" || (f === "cancelled") === !!s.cancelled;
  // 전체 공연의 취소 회차: 오늘 이후가 먼저(가까운 순), 지난 것은 뒤에(최근 순)
  const allCancelled = useMemo(() => {
    const l = shows.flatMap((sh) => sh.sessions.filter((s) => s.cancelled).map((s) => ({ sh, s })));
    const next = l.filter((x) => x.s.date >= today).sort((a, b) => byTime(a.s, b.s)), past = l.filter((x) => x.s.date < today).sort((a, b) => byTime(b.s, a.s));
    return [...next, ...past];
  }, [shows, today]);

  const pick = (s: Show) => {
    if (!confirmDiscard()) return;
    const ds = s.sessions.map((x) => x.date).sort();
    setShowId(s.id); setQ(""); setOpenId(null); setFilter("all");
    setMonth((ds.find((d) => d >= today) ?? ds[ds.length - 1] ?? "").slice(0, 7));
  };
  const leave = () => { if (confirmDiscard()) { setShowId(""); setOpenId(null); } };
  const move = (n: number) => { if (confirmDiscard()) { setMonth(months[mi + n]); setOpenId(null); } };
  const changeFilter = (f: Filter) => { if (confirmDiscard()) { setFilter(f); setOpenId(null); } };
  const toggleForm = (id: string) => { if (confirmDiscard()) setOpenId((o) => (o === id ? null : id)); };

  const save = async (sh: Show, s: Session, note: string | null) => {
    if (busy) return;
    const prev = s.cancelled ? s.cancelNote ?? "" : null;
    setBusy(true);
    const ok = await run((d) => saveSessionCancel(d, s.id, note), `${sh.title} ${dayLabel(s.date)} ${s.time}: ${note === null ? "취소를 해제했어요" : prev === null ? "취소 처리했어요" : "취소 사유를 수정했어요"}.`,
      () => saveSessionCancel(db, s.id, prev), { shows: [sh.id] }); // 그 공연 상세 + 공연 목록 화면만 새로 만들어요
    if (ok) setOpenId(null);
    setBusy(false);
  };
  const release = (sh: Show, s: Session) => {
    if (confirmDiscard() && window.confirm(`${sh.title} ${dayLabel(s.date)} ${s.time} 회차의 취소를 해제할까요?\n취소 표시와 사유가 지워지고 정상 회차로 돌아가요.`)) void save(sh, s, null);
  };

  const row = (sh: Show, s: Session, withTitle: boolean) => {
    const label = `${sh.title} ${dayLabel(s.date)} ${s.time}`, names = castNames(sh, s);
    return (
      <li key={s.id} data-session={s.id} data-cancelled={!!s.cancelled} className={`py-3 ${s.cancelled ? "-mx-4 px-4 shadow-[inset_4px_0_0_var(--cancel)]" : ""}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-44">
            {withTitle && <p className="break-words text-sm font-bold">{sh.title}</p>}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums">
              <span className={withTitle ? "" : "font-bold"}>{dayLabel(s.date)} {s.time}</span>
              {s.cancelled ? <CancelTag /> : <span className="text-xs text-mute">정상</span>}
            </p>
            {names.length > 0 && <p className="mt-0.5 truncate text-xs text-mute">{names.join(", ")}</p>}
            {s.cancelNote && openId !== s.id && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-ink">{s.cancelNote}</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            {s.cancelled ? (
              <>
                <button onClick={() => toggleForm(s.id)} disabled={busy} aria-expanded={openId === s.id} aria-label={`${label} 사유 수정`} className={ghost}>사유 수정</button>
                <button onClick={() => release(sh, s)} disabled={busy} aria-label={`${label} 취소 해제`} className={ghost}>취소 해제</button>
              </>
            ) : <button onClick={() => toggleForm(s.id)} disabled={busy} aria-expanded={openId === s.id} aria-label={`${label} 취소 처리`} className={ghost}>취소 처리</button>}
          </div>
        </div>
        {openId === s.id && <CancelForm key={s.id} s={s} busy={busy} onSave={(n) => void save(sh, s, n)} onClose={() => toggleForm(s.id)} />}
      </li>
    );
  };
  const empty = (t: string) => <p role="status" className="rounded-xl border border-dashed border-line py-8 text-center text-sm text-mute">{t}</p>;

  if (show) {
    const list = inMonth.filter((s) => inFilter(s, filter));
    return (
      <Sec title="공연 취소 관리" right={<button onClick={leave} className={ghost}>다른 공연</button>}>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2" data-testid="picked-show">
          <span className="min-w-0 break-words text-sm font-bold">{show.title}</span>
          <StatusTag status={statusOf(show, today)} />
          <span className="text-xs tabular-nums text-mute">{period(show)} · 취소 {show.sessions.filter((s) => s.cancelled).length} / 전체 {show.sessions.length}회차</span>
        </div>
        {months.length === 0 ? <div className="mt-3">{empty("이 공연에는 등록된 회차가 없어요.")}</div> : (
          <>
            <div className="my-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center">
                <button onClick={() => move(-1)} disabled={mi <= 0} aria-label="이전 달" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-brand disabled:opacity-30"><ChevronLeft size={18} aria-hidden /></button>
                <span className="min-w-[6.5rem] text-center text-sm font-bold tabular-nums">{Number(month.slice(0, 4))}년 {Number(month.slice(5))}월</span>
                <button onClick={() => move(1)} disabled={mi >= months.length - 1} aria-label="다음 달" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-brand disabled:opacity-30"><ChevronRight size={18} aria-hidden /></button>
              </div>
              <div className="jjk-seg" role="group" aria-label="취소 상태 필터">
                {FILTERS.map(([v, label]) => (
                  <button key={v} aria-pressed={filter === v} onClick={() => changeFilter(v)} className="jjk-seg-item px-3">{label} <span className="tabular-nums opacity-70">{inMonth.filter((s) => inFilter(s, v)).length}</span></button>
                ))}
              </div>
            </div>
            {list.length === 0 ? empty(filter === "cancelled" ? "이 달에는 취소된 회차가 없어요." : "이 달에는 정상 회차가 없어요.")
              : <ul aria-label="회차 목록" className="divide-y divide-line border-y border-line">{list.map((s) => row(show, s, false))}</ul>}
          </>
        )}
      </Sec>
    );
  }

  return (
    <Sec title="공연 취소 관리">
      <p className="mb-3 text-xs leading-relaxed text-mute">공연을 고른 뒤 취소된 회차만 표시하세요. 회차와 캐스팅은 지워지지 않고, 해제하면 원래대로 돌아가요.</p>
      <label className="relative block">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="공연명 검색" aria-label="공연명 검색" maxLength={60} className={`${inp} min-h-[44px] pl-9`} />
      </label>
      {q.trim() ? (
        <div className="mt-3">{found.length === 0 ? empty("검색 결과가 없어요.") : (
          <ul aria-label="공연 검색 결과" className="divide-y divide-line rounded-lg border border-line">
            {found.map((s) => (
              <li key={s.id}><button onClick={() => pick(s)} className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left hover:bg-hit">
                <span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{s.title}</span><span className="block text-xs tabular-nums text-mute">{period(s)}</span></span>
                <StatusTag status={statusOf(s, today)} className="shrink-0" />
              </button></li>
            ))}
          </ul>
        )}</div>
      ) : (
        <>
          <h3 className="mb-2 mt-5 text-sm font-bold">취소된 회차 <span className="font-normal tabular-nums text-mute">{allCancelled.length}</span></h3>
          {allCancelled.length === 0 ? empty("취소된 회차가 없어요.") : <ul aria-label="취소된 회차 목록" className="divide-y divide-line border-y border-line">{allCancelled.map(({ sh, s }) => row(sh, s, true))}</ul>}
        </>
      )}
    </Sec>
  );
}
