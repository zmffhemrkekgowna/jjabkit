"use client";

import { DOW, addDays, castRows, fromKey, toKey, visibleOn, type ShowIndex } from "@/lib/casting";

interface Props {
  idx: ShowIndex;
  /** 보여줄 날짜 범위(달력과 같은 범위: 월간이면 그 달, 주간이면 그 주). 'YYYY-MM-DD' 포함 범위. */
  from: string; to: string;
  sel: Set<string>; only: boolean;
  onOpen: (date: string, sid?: string) => void;
}

/**
 * 목록형 스케줄(뮤킷 목록 보기 참고). 회차 한 줄에 날짜 · (요일) · 시간 · 출연 배우 전체.
 * 달력과 같은 데이터·배우 필터를 써요(선택한 배우가 있으면 그 배우가 나오는 회차만). 날짜순, 같은 날은 시간순.
 * 카드·테두리 없이 흰 바탕 글자 중심이에요. 줄 간격은 촘촘하게(위아래 7px, 줄 높이 22px — 2026-12 사용자 요청으로 약 30% 줄임). 회차를 누르면 달력과 같은 상세 시트(하트·내 일정)가 열려요.
 * 이벤트·커튼콜 같은 특이사항은 목록형에서는 보여주지 않아요(사용자 요청 2026-12). 달력형에서는 그대로 보여요.
 */
export default function ListView({ idx, from, to, sel, only, onOpen }: Props) {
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
        const names = castRows(idx, s).map(({ key, a }) => ({ key, id: a.id, n: a.n }));
        return (
          // 한 줄 전체를 누르면 상세 시트가 열려요(투명 버튼을 줄 위에 깔아요).
          <li key={s.id} className="relative grid grid-cols-[auto_auto_auto_minmax(0,1fr)] items-baseline gap-x-2.5 rounded-lg px-1.5 py-[7px] hover:bg-bg sm:gap-x-4 sm:px-3">
            <button onClick={() => onOpen(date, s.id)} className="absolute inset-0 rounded-lg"
              aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[dow]}) ${s.time} ${s.cancelled ? "취소된 회차 " : ""}${names.map((x) => x.n).join(", ")}, 자세히 보기`} />
            <span aria-hidden className="text-[15px] leading-[22px] tabular-nums text-ink sm:text-base sm:leading-[22px]">{String(d.getMonth() + 1).padStart(2, "0")}.{String(d.getDate()).padStart(2, "0")}</span>
            <span aria-hidden className={`text-sm leading-[22px] ${dow === 0 ? "jjk-sun" : dow === 6 ? "jjk-sat" : "text-mute"}`}>({DOW[dow]})</span>
            <span aria-hidden className="text-[15px] leading-[22px] tabular-nums text-ink sm:text-base sm:leading-[22px]">{s.cancelled ? <s className="text-mute">{s.time}</s> : s.time}</span>
            <span className="min-w-0 break-keep text-sm leading-[22px] text-mute [overflow-wrap:anywhere]">
              <span aria-hidden>
                {s.cancelled && <span className="jjk-cancel-text mr-1.5 font-bold">취소</span>}
                {names.map((x, i) => (
                  <span key={x.key} className={sel.has(x.id) ? "font-bold text-brand" : ""}>{x.n}{i < names.length - 1 ? ", " : ""}</span>
                ))}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
