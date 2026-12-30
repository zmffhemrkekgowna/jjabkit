import { Star } from "lucide-react";
import { schedCard } from "@/lib/color";

/** 달력 칸 안의 회차 카드. 시간을 크게, 출연진은 쉼표로 이어서 자연스럽게 줄바꿈해요. 배우는 3명까지 보여주고 더 있으면 …로 줄여요. */
export const CAST_SHOWN = 3;
/** 넓은 화면(lg 이상)에서는 칸이 넓어서 이만큼까지 보여줘요 */
export const CAST_SHOWN_WIDE = 6;

interface Props {
  time: string; star?: boolean; all: string[];
  /** 캐스팅 변경: all과 같은 순서로, 바뀐 배역이면 변경 전 배우 이름(~~변경 전~~→바뀐 배우로 보여요). 바뀐 배역은 3명 밖이어도 항상 보여요. */
  from?: (string | undefined)[];
  /** hit: 고른 배우가 나오는 회차, dim: 고른 배우가 안 나오는 회차(흐리게) */
  state?: "normal" | "hit" | "dim";
  /** 공연별 스케줄 색(#rrggbb). 있으면 이 색을 부드러운 파스텔로 바꿔 카드 바탕에 쓰고, 글자는 같은 계열의 진한 색이에요(다크 모드는 저장된 색 그대로). 비어 있으면 기본 카드색이에요. */
  color?: string;
  /** 취소된 회차: 공연 색 대신 옅은 바탕 + 시간 취소선 + '취소' */
  cancelled?: boolean;
  as?: "button" | "span";
  onClick?: () => void;
  ariaLabel?: string;
}

export default function SlotCard({ time, star, all, from, state = "normal", color, cancelled = false, as = "button", onClick, ariaLabel }: Props) {
  const changed = (i: number) => !!from?.[i];
  // 넓은 화면 범위(6명) + 그 밖이라도 바뀐 배역. 앞 3명 밖의 바뀌지 않은 배우는 넓은 화면에서만 보여요(순서는 그대로).
  const list = all.map((_, i) => i).filter((i) => i < CAST_SHOWN_WIDE || changed(i));
  const wideOnly = (i: number) => i >= CAST_SHOWN && !changed(i);
  const hiddenNarrow = all.length - list.filter((i) => !wideOnly(i)).length, hiddenWide = all.length - list.length;
  const name = (i: number) => changed(i)
    ? <span key={i}><s className="opacity-60">{from![i]}</s>→<span className="font-bold">{all[i]}</span></span>
    : <span key={i}>{all[i]}</span>;
  const title = all.map((n, i) => (changed(i) ? `${from![i]}→${n}` : n)).join(" / ");
  const sc = color && state !== "hit" && !cancelled ? schedCard(color) : null;
  const tinted = !!sc;
  const style = sc?.style;
  const cls = `block w-full min-w-0 rounded-md px-1 py-1 text-left leading-tight transition sm:px-1.5 ${cancelled ? `jjk-cancel-slot ${state === "hit" ? "outline outline-1 outline-[var(--brand)]" : ""}` : state === "hit" ? "bg-brand text-onbrand" : sc ? sc.className : "bg-slot text-onslot"} ${state === "dim" ? "opacity-40" : ""} ${as === "button" ? (tinted ? "hover:brightness-95" : "hover:brightness-110") : ""}`;
  const body = (
    <>
      {cancelled && <span className="jjk-cancel-text block text-[10px] font-extrabold leading-tight sm:text-[11px]">취소</span>}
      <span className="flex items-center gap-x-0.5 text-[11px] font-bold tabular-nums sm:gap-x-1 sm:text-xs">{cancelled ? <s>{time}</s> : time}{star && <Star size={10} aria-hidden />}</span>
      <span className={`mt-0.5 block break-keep text-[9px] leading-[1.3] [overflow-wrap:anywhere] sm:text-[10px] ${tinted ? "" : "opacity-90"}`}>{list.map((i, k) => <span key={i} className={wideOnly(i) ? "hidden lg:inline" : ""}>{k > 0 && ", "}{name(i)}</span>)}
        {hiddenNarrow > 0 && <span className={hiddenWide > 0 ? "" : "lg:hidden"}> …</span>}</span>
    </>
  );
  return as === "button"
    ? <button onClick={onClick} aria-label={ariaLabel} title={title} style={style} className={cls}>{body}</button>
    : <span title={title} style={style} className={cls}>{body}</span>;
}
