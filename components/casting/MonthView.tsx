"use client";

import SlotCard from "./SlotCard";
import { DOW, actorOf, castRows, dayHasChange, addDays, fmtDate, matches, toKey, visibleOn, type ShowIndex } from "@/lib/casting";
import type { EventItem } from "@/types/event";
import { readableOn } from "@/lib/color";
import { eventColor } from "@/lib/eventColor";

interface Props {
  idx: ShowIndex; cursor: Date; sel: Set<string>; only: boolean; today: string;
  events?: EventItem[];
  /** 공연별 스케줄 색: 이 달력의 모든 회차 카드에 같은 색을 써요 */
  color?: string;
  onOpen: (date: string, sid?: string) => void;
  /** 고른 날짜(없으면 ""). 날짜 칸을 누르면 onSelectDate가 불려요. */
  selected?: string; onSelectDate?: (date: string) => void;
  onOpenEvent?: (e: EventItem) => void;
}

interface Bar { ev: EventItem; col: number; span: number; lane: number; contLeft: boolean; contRight: boolean }

/** 한 주(7칸) 안에서 이벤트 막대의 위치와 줄(lane)을 정해요. inMonth가 false인 칸에는 막대를 그리지 않아요(사용자 달력은 모두 true로 넘겨 앞·뒤 달 날짜에도 그려요). */
export function weekBars(events: EventItem[], keys: string[], inMonth: boolean[]): { bars: Bar[]; lanes: number } {
  const raw: Omit<Bar, "lane">[] = [];
  for (const ev of events) {
    if (!ev.startsOn) continue;
    const s = ev.startsOn, e = ev.endsOn || ev.startsOn;
    const hit = keys.map((k, i) => (inMonth[i] && k >= s && k <= e ? i : -1)).filter((i) => i >= 0);
    if (hit.length === 0) continue;
    const col = hit[0], span = hit[hit.length - 1] - col + 1;
    raw.push({ ev, col, span, contLeft: s < keys[col], contRight: e > keys[col + span - 1] });
  }
  raw.sort((a, b) => a.col - b.col || b.span - a.span || a.ev.title.localeCompare(b.ev.title));
  const ends: number[] = [];
  const bars = raw.map((r) => {
    let lane = ends.findIndex((end) => end < r.col);
    if (lane < 0) { lane = ends.length; ends.push(0); }
    ends[lane] = r.col + r.span - 1;
    return { ...r, lane };
  });
  return { bars, lanes: ends.length };
}

export default function MonthView({ idx, cursor, sel, only, today, events = [], color, onOpen, onOpenEvent, selected = "", onSelectDate }: Props) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
  const days: Date[] = [];
  for (let d = addDays(first, -first.getDay()); d <= last || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d);
  const weeks: Date[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  return (
    <div>
      <div role="grid" aria-label={`${cursor.getFullYear()}년 ${cursor.getMonth() + 1}월 캐스팅 달력`} className="overflow-hidden rounded-2xl border border-line bg-card">
        {/* 7요일이 화면 너비에 딱 맞게 들어가요. 이벤트는 날짜 아래에 기간만큼 길게 이어진 막대로 보여요. */}
        <div className="grid grid-cols-7 py-2 text-center text-xs text-mute">
          {DOW.map((w, i) => <div key={w} className={i === 0 ? "text-brand" : ""}>{w}</div>)}
        </div>
        <div className="space-y-px border-t border-line bg-line [--lane:1.25rem] sm:[--lane:1.5rem]">
          {weeks.map((week) => {
            const keys = week.map(toKey);
            const inMonth = week.map((d) => d.getMonth() === cursor.getMonth());
            // 같은 주에 걸친 앞·뒤 달 날짜에도 회차와 이벤트를 보여줘요(날짜 숫자만 흐리게).
            const { bars, lanes } = weekBars(events, keys, keys.map(() => true));
            return (
              <div key={keys[0]} role="row" className="relative">
                <div className="grid grid-cols-7 gap-px bg-line">
                  {week.map((day, i) => {
                    const k = keys[i];
                    const list = visibleOn(idx, k, sel, only);
                    const hit = sel.size > 0 ? list.filter((s) => matches(idx, s, sel)).length : 0;
                    const isToday = k === today;
                    const changedDay = dayHasChange(idx, k);
                    const dateCls = !inMonth[i] ? "opacity-30" : day.getDay() === 0 ? "text-brand" : "";
                    return (
                      <div key={k} role="gridcell" data-date={k} aria-selected={k === selected} className={`flex min-h-[3.75rem] min-w-0 flex-col gap-0.5 px-0.5 pb-0.5 sm:min-h-[5rem] sm:gap-1 sm:px-1 sm:pb-1 ${hit > 0 ? "bg-hit" : !inMonth[i] ? "bg-bg" : "bg-card"} ${k === selected ? "outline outline-2 -outline-offset-2 outline-[var(--brand)]" : ""}`}>
                        {onSelectDate ? (
                          <button onClick={() => onSelectDate(k)} aria-label={`${fmtDate(day)} 회차 보기${changedDay ? ", 캐스팅 변경 있음" : ""}`} className="flex h-7 shrink-0 items-center justify-center">
                            <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] tabular-nums sm:text-xs ${isToday ? "bg-brand font-bold text-onbrand" : dateCls}`}>{day.getDate()}</span>
                            {changedDay && <span aria-hidden className={`jjk-change -ml-0.5 text-[12px] font-black leading-none sm:text-[13px] ${!inMonth[i] ? "opacity-30" : ""}`}>!</span>}
                          </button>
                        ) : (
                          <span className="flex h-7 shrink-0 items-center justify-center">
                            <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] tabular-nums sm:text-xs ${isToday ? "bg-brand font-bold text-onbrand" : dateCls}`}>{day.getDate()}</span>
                            {changedDay && <span aria-label="캐스팅 변경 있음" className={`jjk-change -ml-0.5 text-[12px] font-black leading-none sm:text-[13px] ${!inMonth[i] ? "opacity-30" : ""}`}>!</span>}
                          </span>
                        )}
                        {lanes > 0 && <span aria-hidden style={{ height: `calc(${lanes} * var(--lane))` }} className="block shrink-0" />}
                        {list.map((s) => {
                          const ok = sel.size > 0 && matches(idx, s, sel);
                          const rows = castRows(idx, s), all = rows.map((x) => x.a.n), from = rows.map((x) => x.from);
                          return <SlotCard key={s.id} color={color} time={s.time} cancelled={s.cancelled} star={s.curtain} all={all} from={from} state={sel.size > 0 ? (ok ? "hit" : "dim") : "normal"} onClick={() => onOpen(k, s.id)} ariaLabel={`${fmtDate(day)} ${s.time} ${s.cancelled ? "취소된 회차 " : ""}${rows.map((x) => (x.from ? `${x.a.n}(${x.from}에서 변경)` : x.a.n)).join(", ")}, 전체 출연진 보기`} />;
                        })}
                      </div>
                    );
                  })}
                </div>
                {bars.length > 0 && (
                  <div className="pointer-events-none absolute inset-x-0 top-7">
                    {bars.map((b) => (
                      <button key={b.ev.id} onClick={() => onOpenEvent?.(b.ev)} aria-label={`이벤트 ${b.ev.title}, 자세히 보기`}
                        style={{ top: `calc(${b.lane} * var(--lane))`, height: "calc(var(--lane) - 2px)", left: `calc(${b.col} / 7 * 100% + 1px)`, width: `calc(${b.span} / 7 * 100% - 2px)`, background: eventColor(b.ev), color: readableOn(eventColor(b.ev)) }}
                        className={`pointer-events-auto absolute truncate px-1 text-left text-[10px] font-bold leading-[calc(1.25rem-2px)] sm:px-1.5 sm:text-xs sm:leading-[calc(1.5rem-2px)] ${b.contLeft ? "rounded-l-none" : "rounded-l-md"} ${b.contRight ? "rounded-r-none" : "rounded-r-md"}`}>
                        {b.ev.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
