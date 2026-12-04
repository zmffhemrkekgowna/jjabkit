"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, firstSession, fmtDate, fromKey, lastSession, matches, toKey, weekStart, type ShowIndex } from "@/lib/casting";
import { todayKST } from "@/lib/period";
import { useTodayKST } from "@/lib/useToday";
import CastFilter from "./CastFilter";
import MonthView from "./MonthView";
import WeekView from "./WeekView";
import ListView from "./ListView";
import DayPanel from "./DayPanel";
import ShareBar from "../ShareBar";
import { castingSpec } from "@/lib/calendarImage";
import type { EventItem } from "@/types/event";
import { displayEvents } from "@/lib/eventScope";
import { useSwipe } from "@/lib/useSwipe";

interface Props {
  showTitle: string;
  idx: ShowIndex; sel: Set<string>; only: boolean; setOnly: (v: boolean) => void;
  toggle: (id: string) => void; selectMany: (ids: string[]) => void; reset: () => void; onOpen: (date: string, sid?: string) => void;
  events?: EventItem[]; onOpenEvent?: (e: EventItem) => void;
  /** 공연별 스케줄 색(달력 카드·PNG에 써요) */
  color?: string;
}

export default function CastingScheduler({ showTitle, idx, sel, only, setOnly, toggle, selectMany, reset, onOpen, events = [], onOpenEvent, color }: Props) {
  const [view, setView] = useState<"month" | "week">("month");
  // 달력형/목록형. 바꿔도 배우 필터·보고 있던 달(주)·월간/주간 선택은 그대로예요(같은 상태를 같이 써요).
  const [layout, setLayout] = useState<"calendar" | "list">("calendar");
  const [cursor, setCursor] = useState<Date>(idx.start);
  const [note, setNote] = useState("");
  const [selDate, setSelDate] = useState(""); // 월간 달력에서 고른 날짜(그날의 회차를 달력 옆·아래에 크게 보여줘요)
  // 오늘(한국 시간)은 서버와 브라우저가 달라 렌더 중에 계산하면 어긋날 수 있어서 마운트 후에 정해지고(첫 값 ""), 자정이 지나면 바뀌어요.
  const today = useTodayKST("");
  // 달력 막대: 전체 회차는 첫~마지막 회차 날짜, 특정 회차는 고른 날짜(이어진 날짜끼리 한 막대), 기간은 그대로. 날짜별 칩·회차별 배지는 원래 이벤트(events)로 판단해요.
  const barEvents = useMemo(() => displayEvents(events, [...idx.byDate.keys()]), [events, idx]);

  useEffect(() => {
    const t = fromKey(todayKST());
    setCursor(t < idx.start ? idx.start : t > idx.end ? idx.end : t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 달을 바꾸면 고른 날짜는 새 달력에 보이는 칸(같은 주에 걸친 앞·뒤 달 날짜 포함)일 때만 남겨요.
  useEffect(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1), last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const from = weekStart(first), to = addDays(weekStart(last), 6);
    setSelDate((d) => (d && fromKey(d) >= from && fromKey(d) <= to ? d : ""));
  }, [cursor]);
  const hits = idx.sessions.filter((s) => matches(idx, s, sel)).length;
  const clamp = (d: Date) => (d < idx.start ? idx.start : d > idx.end ? idx.end : d);
  const [slide, setSlide] = useState<"" | "prev" | "next">(""); // 넘긴 방향(달력이 그쪽에서 살짝 밀려 들어와요)
  const step = (dir: -1 | 1) => {
    setSlide(dir < 0 ? "prev" : "next");
    setCursor((c) => clamp(view === "month" ? new Date(c.getFullYear(), c.getMonth() + dir, 1) : addDays(c, 7 * dir)));
  };
  const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
  const canPrev = view === "month" ? !sameMonth(cursor, idx.start) : weekStart(cursor) > weekStart(idx.start);
  const canNext = view === "month" ? !sameMonth(cursor, idx.end) : weekStart(cursor) < weekStart(idx.end);
  const ws = weekStart(cursor), we = addDays(ws, 6);
  const title = view === "month" ? `${cursor.getFullYear()}년 ${cursor.getMonth() + 1}월` : `${ws.getMonth() + 1}/${ws.getDate()} ~ ${we.getMonth() + 1}/${we.getDate()}`;
  // 빠른 이동. 필터를 골랐다면 그 조건에 맞는 회차만 대상으로 해요.
  const filtering = sel.size > 0;
  const goDate = (key: string) => { setCursor(fromKey(key)); setSelDate(key); };
  const goToday = () => {
    const t = fromKey(todayKST());
    setCursor(clamp(t));
    setNote(t < idx.start || t > idx.end ? "오늘은 공연 기간이 아니에요. 가장 가까운 날짜로 이동했어요." : "");
  };
  const goEdge = (which: "first" | "last") => {
    const s = which === "first" ? firstSession(idx, sel) : lastSession(idx, sel);
    if (!s) { setNote(idx.sessions.length === 0 ? "등록된 회차가 아직 없어요." : "선택한 배우가 나오는 회차가 없어요."); return; }
    setNote(`${which === "first" ? "첫" : "마지막"} 회차: ${fmtDate(fromKey(s.date))} ${s.time}`); goDate(s.date);
  };
  // 달력을 손가락으로 왼쪽으로 밀면 다음 달(주), 오른쪽으로 밀면 이전 달(주). 공연 기간 밖으로는 넘어가지 않아요(버튼과 같아요).
  const swipe = useSwipe(() => { if (canPrev) step(-1); }, () => { if (canNext) step(1); });
  const slideCls = slide === "next" ? "jjk-slide-next" : slide === "prev" ? "jjk-slide-prev" : "";

  return (
    <>
      <CastFilter idx={idx} sel={sel} toggle={toggle} selectMany={selectMany} reset={reset} only={only} setOnly={setOnly} hits={hits} />
      {/* 월 이동 막대: 화살표·제목·월간/주간 버튼을 모두 44px 높이로 맞춰 한 줄에 정렬해요. */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-1">
          <button onClick={() => step(-1)} disabled={!canPrev} aria-label="이전" className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-bg hover:text-brand disabled:text-line disabled:hover:bg-transparent"><ChevronLeft size={20} aria-hidden /></button>
          <h2 className="min-w-[7rem] text-center text-lg font-bold tabular-nums min-[360px]:min-w-[8rem]">{title}</h2>
          <button onClick={() => step(1)} disabled={!canNext} aria-label="다음" className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-bg hover:text-brand disabled:text-line disabled:hover:bg-transparent"><ChevronRight size={20} aria-hidden /></button>
        </div>
        <div className="jjk-seg" role="group" aria-label="보기 방식">
          <button aria-pressed={view === "month"} onClick={() => setView("month")} className="jjk-seg-item">월간</button>
          <button aria-pressed={view === "week"} onClick={() => setView("week")} className="jjk-seg-item">주간</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-2" role="group" aria-label="빠른 이동">
        <button onClick={goToday} className="jjk-btn jjk-btn-outline px-5">오늘</button>{/* '다음 회차' 버튼은 없앴어요(2026-12) */}
        <button onClick={() => goEdge("first")} disabled={idx.sessions.length === 0} className="min-h-[44px] rounded-full px-2.5 text-sm text-mute underline underline-offset-4 hover:text-brand disabled:text-line">첫 회차</button>
        <button onClick={() => goEdge("last")} disabled={idx.sessions.length === 0} className="min-h-[44px] rounded-full px-2.5 text-sm text-mute underline underline-offset-4 hover:text-brand disabled:text-line">마지막 회차</button>
      </div>
      <p role="status" aria-live="polite" className={note ? "text-sm text-mute" : "sr-only"}>{note}</p>
      {idx.sessions.length === 0 && <p className="rounded-xl border border-line bg-card p-3 text-sm text-mute">아직 등록된 회차가 없어요. 회차가 올라오면 여기서 캐스팅을 볼 수 있어요.</p>}

      <ShareBar
        build={() => castingSpec(showTitle, idx, cursor, sel, only, color)}
        fileBase={`${showTitle}-${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`}
        shareTitle={`${showTitle} 캐스팅`} shareText={`${showTitle} ${cursor.getFullYear()}년 ${cursor.getMonth() + 1}월 캐스팅 스케줄`} withUrl
      />

      {/* 달력 바로 위: (필터 설명) + 달력형/목록형 전환(작은 세그먼트, 오른쪽) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {filtering && layout === "calendar" ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mute" aria-label="달력 표시 설명">
            <span className="inline-flex items-center gap-1"><span aria-hidden className="inline-block h-3 w-3 rounded-sm bg-brand" />선택한 배우가 나오는 회차</span>
          </p>
        ) : <span />}
        <div className="jjk-seg jjk-seg-sm" role="group" aria-label="일정 보기 형태">
          <button aria-pressed={layout === "calendar"} onClick={() => setLayout("calendar")} className="jjk-seg-item">달력형</button>
          <button aria-pressed={layout === "list"} onClick={() => setLayout("list")} className="jjk-seg-item">목록형</button>
        </div>
      </div>

      {layout === "list" ? (
        <div {...swipe} key={`l-${title}`} className={slideCls} data-testid="list-swipe">
          <ListView idx={idx} sel={sel} only={only} events={events} onOpen={onOpen} onOpenEvent={onOpenEvent}
            from={toKey(view === "month" ? new Date(cursor.getFullYear(), cursor.getMonth(), 1) : ws)}
            to={toKey(view === "month" ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0) : we)} />
        </div>
      ) : view === "month" ? (
        <div className="space-y-3 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-4 lg:space-y-0">
          <div {...swipe} key={`m-${title}`} className={slideCls} data-testid="calendar-swipe">
          <MonthView color={color} idx={idx} cursor={cursor} sel={sel} only={only} today={today} events={barEvents} onOpen={(d, sid) => { setSelDate(d); onOpen(d, sid); }} onOpenEvent={onOpenEvent} selected={selDate} onSelectDate={setSelDate} />
          </div>
          <div className="lg:sticky lg:top-24">
            {selDate
              ? <DayPanel idx={idx} date={selDate} sel={sel} only={only} events={events} onOpen={onOpen} onOpenEvent={onOpenEvent} />
              : <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-mute">달력에서 날짜를 누르면 그날의 회차와 출연진이 여기에 크게 보여요.</p>}
          </div>
        </div>
      ) : (
        <div {...swipe} key={`w-${title}`} className={slideCls} data-testid="calendar-swipe">
          <WeekView idx={idx} cursor={cursor} sel={sel} only={only} onOpen={onOpen} />
        </div>
      )}

    </>
  );
}
