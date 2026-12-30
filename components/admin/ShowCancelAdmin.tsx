"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Show } from "@/types/show";
import { period } from "@/lib/casting";
import { statusOf } from "@/lib/status";
import { useTodayKST } from "@/lib/useToday";
import { CANCEL_NOTE_MAX, saveShowCancel, type CancelInput } from "@/lib/db/showCancel";
import { CancelTag, StatusTag } from "../ui/Tags";
import { confirmDiscard, useDirty } from "./dirty";
import { Fld, Sec, btn, ghost, inp, useAdminRun } from "./shared";

type Filter = "all" | "cancelled" | "normal";
const FILTERS: [Filter, string][] = [["all", "전체"], ["cancelled", "취소"], ["normal", "정상"]];
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
const dots = (d: string) => d.replace(/-/g, ".");

/** 취소 처리·내용 수정 입력 칸. 저장을 눌러야만 반영돼요. */
function CancelForm({ show, today, busy, onSave, onClose }: { show: Show; today: string; busy: boolean; onSave: (v: CancelInput) => void; onClose: () => void }) {
  const init = { from: show.cancelFrom || today, note: show.cancelNote ?? "" };
  const [from, setFrom] = useState(init.from);
  const [note, setNote] = useState(init.note);
  useDirty(`cancel-${show.id}`, "공연 취소 입력", from !== init.from || note !== init.note);
  const off = from ? show.sessions.filter((s) => s.date >= from).length : 0, keep = show.sessions.length - off;
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-line bg-bg p-3" data-testid="cancel-form">
      <Fld label="취소 적용일 (이 날짜부터의 회차가 취소로 표시돼요)">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inp} min-h-[44px] sm:max-w-[12rem]`} />
      </Fld>
      <p className="text-xs text-mute" aria-live="polite">{!from ? "취소 적용일을 입력해 주세요." : show.sessions.length === 0 ? "등록된 회차가 없어요. 공연에만 취소 표시가 붙어요." : `전체 ${show.sessions.length}회차 중 ${off}회차가 취소로 표시돼요.${keep > 0 ? ` 앞의 ${keep}회차는 이미 열린 공연으로 남아요. 모두 취소하려면 첫 회차 날짜로 바꾸세요.` : ""}`}</p>
      <Fld label="취소 사유·공지 (선택, 공연 상세에 그대로 보여요)">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={CANCEL_NOTE_MAX} className={inp} placeholder="예) 제작사 사정으로 공연이 취소되었습니다." />
      </Fld>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => onSave({ from, note })} disabled={busy || !from} className={`${btn} min-h-[44px]`}>{show.cancelFrom ? "수정 저장" : "취소 처리 저장"}</button>
        <button onClick={onClose} disabled={busy} className={ghost}>닫기</button>
      </div>
    </div>
  );
}

/**
 * 공연 취소 관리(DB 0023). 공연 삭제와는 별개예요 — 취소해도 공연 정보·출연진·회차는 그대로 남고, 사용자 화면에 취소 표시만 붙어요.
 * 개막일·종료일로 계산하는 상태(공연 중 등)도 바꾸지 않아요. 해제하면 원래 상태로 돌아가요.
 */
export default function ShowCancelAdmin({ shows }: { shows: Show[] }) {
  const { db, run } = useAdminRun();
  const today = useTodayKST();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 취소된 공연 → 공연 중 → 개막 예정 → 종료 순, 같은 묶음은 이름순
  const sorted = useMemo(() => {
    const rank = (s: Show) => { if (s.cancelFrom) return 0; const st = statusOf(s, today); return st === "running" ? 1 : st === "upcoming" || !st ? 2 : 3; };
    return [...shows].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "ko"));
  }, [shows, today]);
  const found = sorted.filter((s) => norm(s.title).includes(norm(q)));
  const inFilter = (s: Show, f: Filter) => f === "all" || (f === "cancelled") === !!s.cancelFrom;
  const list = found.filter((s) => inFilter(s, filter));

  const toggleForm = (id: string) => { if (confirmDiscard()) setOpenId((o) => (o === id ? null : id)); };
  const before = (s: Show): CancelInput | null => (s.cancelFrom ? { from: s.cancelFrom, note: s.cancelNote ?? "" } : null);
  const save = async (s: Show, v: CancelInput | null) => {
    if (busy) return;
    const prev = before(s);
    setBusy(true);
    const ok = await run((d) => saveShowCancel(d, s.id, v), `${s.title}: ${v ? (prev ? "취소 내용을 수정했어요" : "취소 처리했어요") : "취소를 해제했어요"}.`,
      () => saveShowCancel(db, s.id, prev), { shows: [s.id] }); // 그 공연 상세 + 공연 목록 화면만 새로 만들어요
    if (ok) setOpenId(null);
    setBusy(false);
  };
  const release = (s: Show) => {
    if (confirmDiscard() && window.confirm(`'${s.title}'의 취소를 해제할까요?\n취소 표시와 취소 사유가 지워지고 원래 상태로 돌아가요.`)) void save(s, null);
  };

  return (
    <Sec title="공연 취소 관리" right={<span className="text-xs tabular-nums text-mute">{list.length}개</span>}>
      <p className="mb-3 text-xs leading-relaxed text-mute">취소해도 공연 정보·출연진·회차는 지워지지 않아요. 사용자 화면의 목록·상세·달력·오늘공연·내 일정에 취소 표시만 붙고, 해제하면 원래대로 돌아가요.</p>
      <label className="relative block">
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="공연명 검색" aria-label="공연명 검색" maxLength={60} className={`${inp} min-h-[44px] pl-9`} />
      </label>
      <div className="jjk-seg my-3" role="group" aria-label="취소 상태 필터">
        {FILTERS.map(([v, label]) => (
          <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)} className="jjk-seg-item">{label} <span className="tabular-nums opacity-70">{found.filter((s) => inFilter(s, v)).length}</span></button>
        ))}
      </div>
      {list.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-line py-8 text-center text-sm text-mute">{shows.length === 0 ? "등록된 공연이 없어요." : q.trim() ? "검색 결과가 없어요." : filter === "cancelled" ? "취소된 공연이 없어요." : "정상 공연이 없어요."}</p>
      ) : (
        <ul aria-label="공연 목록" className="divide-y divide-line border-y border-line">
          {list.map((s) => (
            <li key={s.id} data-show={s.id} data-cancelled={!!s.cancelFrom} className={`py-3 ${s.cancelFrom ? "-mx-4 border-l-4 border-l-[var(--cancel)] pl-3 pr-4" : ""}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words text-sm font-bold">{s.title || "(제목 없음)"}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-mute">
                    {s.cancelFrom ? <CancelTag /> : <StatusTag status={statusOf(s, today)} />}
                    <span>{period(s)}</span>
                    {s.cancelFrom && <span>{dots(s.cancelFrom)}부터 취소</span>}
                  </p>
                  {s.cancelNote && openId !== s.id && <p className="mt-1.5 whitespace-pre-wrap break-words text-xs text-ink">{s.cancelNote}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  {s.cancelFrom ? (
                    <>
                      <button onClick={() => toggleForm(s.id)} disabled={busy} aria-expanded={openId === s.id} aria-label={`${s.title} 취소 내용 수정`} className={ghost}>내용 수정</button>
                      <button onClick={() => release(s)} disabled={busy} aria-label={`${s.title} 취소 해제`} className={ghost}>취소 해제</button>
                    </>
                  ) : <button onClick={() => toggleForm(s.id)} disabled={busy} aria-expanded={openId === s.id} aria-label={`${s.title} 취소 처리`} className={ghost}>취소 처리</button>}
                </div>
              </div>
              {openId === s.id && <CancelForm key={s.id} show={s} today={today} busy={busy} onSave={(v) => void save(s, v)} onClose={() => toggleForm(s.id)} />}
            </li>
          ))}
        </ul>
      )}
    </Sec>
  );
}
