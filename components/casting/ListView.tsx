"use client";

import { DOW, addDays, castRows, fromKey, toKey, visibleOn, type ShowIndex } from "@/lib/casting";
import { CurtainTag } from "../ui/Tags";
import type { EventItem } from "@/types/event";
import { eventApplies, usableEvent } from "@/lib/eventScope";

interface Props {
  idx: ShowIndex;
  /** 보여줄 날짜 범위(달력과 같은 범위: 월간이면 그 달, 주간이면 그 주). 'YYYY-MM-DD' 포함 범위. */
  from: string; to: string;
  sel: Set<string>; only: boolean; events?: EventItem[];
  onOpen: (date: string, sid?: string) => void; onOpenEvent?: (e: EventItem) => void;
}

/**
 * 목록형 스케줄(뮤킷 목록 보기 참고). 회차 한 줄에 날짜 · (요일) · 시간 · 출연 배우 전체.
 * 달력과 같은 데이터·배우 필터를 써요(선택한 배우가 있으면 그 배우가 나오는 회차만). 날짜순, 같은 날은 시간순.
 * 카드·테두리 없이 흰 바탕 글자 중심이에요. 회차를 누르면 달력과 같은 상세 시트(하트·내 일정)가 열려요.
 */
export default function ListView({ idx, from, to, sel, only, events = [], onOpen, onOpenEvent }: Props) {
  const filtering = sel.size > 0;
  const rows: { date: string; s: ReturnType<typeof visibleOn>[number] }[] = [];
  for (let d = fromKey(from); toKey(d) <= to; d = addDays(d, 1)) {
    const k = toKey(d);
    for (const s of visibleOn(idx, k, sel, only)) rows.push({ date: k, s }); // byDate는 이미 시간순이에요
  }

  if (rows.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-mute">
        {filtering ? "이 기간에 선택한 배우가 나오는 회차가 없어요." : "이 기간에 등록된 회차가 없어요."}
      </p>
    );
  }

  return (
    <ol aria-label="회차 목록">
      {rows.map(({ date, s }) => {
        const d = fromKey(date), dow = d.getDay();
        const evs = events.filter((e) => usableEvent(e) && eventApplies(e, date, s.time));
        const names = castRows(idx, s).map(({ key, a }) => ({ key, id: a.id, n: a.n }));
        return (
          // 한 줄 전체를 누르면 상세 시트가 열려요(투명 버튼을 줄 위에 깔아요). 이벤트 배지는 그 위에 따로 눌려요.
          <li key={s.id} className="relative grid grid-cols-[auto_auto_auto_minmax(0,1fr)] items-baseline gap-x-2.5 rounded-lg px-1.5 py-2.5 hover:bg-bg sm:gap-x-4 sm:px-3">
            <button onClick={() => onOpen(date, s.id)} className="absolute inset-0 rounded-lg"
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[dow]}) ${s.time} ${names.map((x) => x.n).join(", ")}, 자세히 보기`} />
            <span aria-hidden className="text-[15px] tabular-nums text-ink sm:text-base">{String(d.getMonth() + 1).padStart(2, "0")}.{String(d.getDate()).padStart(2, "0")}</span>
            <span aria-hidden className={`text-sm ${dow === 0 ? "jjk-sun" : dow === 6 ? "jjk-sat" : "text-mute"}`}>({DOW[dow]})</span>
            <span aria-hidden className="text-[15px] tabular-nums text-ink sm:text-base">{s.time}</span>
            <span className="min-w-0 break-keep text-sm leading-6 text-mute [overflow-wrap:anywhere]">
              <span aria-hidden>
                {names.map((x, i) => (
                  <span key={x.key} className={sel.has(x.id) ? "font-bold text-brand" : ""}>{x.n}{i < names.length - 1 ? ", " : ""}</span>
                ))}
              </span>
              {(s.curtain || evs.length > 0) && (
                <span className="mt-1 flex flex-wrap gap-1">
                  {s.curtain && <CurtainTag />}
                  {evs.map((e) => (
                    <button key={e.id} data-event-badge onClick={() => onOpenEvent?.(e)} aria-label={`이벤트 ${e.title}, 자세히 보기`}
                      className="relative z-10 rounded bg-hit px-1.5 py-0.5 text-xs font-medium leading-4 text-brand hover:underline">{e.title}</button>
                  ))}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
