"use client";

import { useEffect, useRef } from "react";
import { CalendarCheck, CalendarPlus, Clock, X } from "lucide-react";
import { actorOf, canonSel, castRows, fmtDate, fromKey, matches, visibleOn, type ShowIndex } from "@/lib/casting";
import { useFavorites } from "@/lib/favorites";
import { useMySched } from "@/lib/mySched";
import { useDialogFocus } from "@/lib/useDialogFocus";
import Avatar from "../ui/Avatar";
import { HeartButton } from "../ui/HeartButton";
import { CancelTag, CurtainTag } from "../ui/Tags";

interface Props {
  idx: ShowIndex; date: string; focusId?: string; sel: Set<string>; only: boolean;
  toggle: (id: string) => void; onClose: () => void;
  /** 마이페이지에서 열 때: sel은 관심 배우이고, 한 명이라도 출연하면 강조해요 */
  favMode?: boolean;
}

/** 날짜·회차를 누르면 올라오는 하단 시트: 시간, 전체 출연진(하트), 내 일정 추가·삭제 */
export default function SessionSheet({ idx, date, focusId, sel, only, toggle, onClose, favMode = false }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const fav = useFavorites();
  const mine = useMySched();
  useDialogFocus(dialogRef, onClose, closeRef); // 포커스 이동·가두기·Esc·배경 스크롤 방지·닫을 때 포커스 복귀
  useEffect(() => { if (focusId) document.getElementById(`sess-${focusId}`)?.scrollIntoView({ block: "nearest" }); }, [focusId]);

  const selC = canonSel(idx, sel);
  const list = favMode ? idx.byDate.get(date) ?? [] : visibleOn(idx, date, sel, only);
  const title = fmtDate(fromKey(date));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="session-sheet-title" onClick={(e) => e.stopPropagation()}
        className="sheet max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card pb-4 shadow-2xl">
        <div className="sticky top-0 z-10 bg-card px-4 pb-2 pt-3">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" />
          <div className="flex items-center justify-between">
            <div>
              <h2 id="session-sheet-title" className="text-lg font-bold">{title}</h2>
              <p className="text-xs text-mute">
                {list.length}회차 · {favMode ? "하트로 관심 배우를 등록해요" : "배우를 누르면 필터에, 하트를 누르면 관심 배우에 추가돼요"}
              </p>
            </div>
            <button ref={closeRef} onClick={onClose} aria-label="닫기" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line"><X size={18} aria-hidden /></button>
          </div>
        </div>

        <div className="space-y-3 px-4 pt-1">
          {list.map((s) => {
            const ok = sel.size > 0 && (favMode ? castRows(idx, s).some((x) => selC.has(x.a.id)) : matches(idx, s, sel));
            return (
              <article key={s.id} id={`sess-${s.id}`}
                className={`rounded-2xl border p-3 ${ok ? "border-brand bg-hit" : "border-line"} ${s.id === focusId ? "ring-2 ring-brand" : ""}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Clock size={16} aria-hidden />
                  <span className="text-lg font-bold tabular-nums">{s.cancelled ? <s className="text-mute">{s.time}</s> : s.time}</span>
                  {s.cancelled && <CancelTag />}
                  {s.curtain && <CurtainTag />}
                  {ok && <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-onbrand">{favMode ? "관심 배우 출연" : "선택 조건 일치"}</span>}
                </div>
                {s.cancelled && s.cancelNote && <p className="jjk-cancel-box mb-2 whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm">{s.cancelNote}</p>}
                <ul className="grid gap-1">
                  {castRows(idx, s).map(({ key, role, a, from }) => {
                    const on = selC.has(a.id);
                    return (
                      <li key={key} className={`flex items-center rounded-xl pr-1 ${on ? "bg-brand text-onbrand" : "hover:bg-bg"}`}>
                        <button onClick={() => !favMode && a.id && toggle(a.id)} aria-pressed={on}
                          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left">
                          <Avatar name={a.n} size={38} />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold">{from && <><s className={`font-normal ${on ? "opacity-80" : "text-mute"}`}>{from}</s> → </>}{a.n}{from && <span className="sr-only"> (캐스팅 변경)</span>}</span>
                            {role && <span className={`block truncate text-xs ${on ? "opacity-80" : "text-mute"}`}>{role.name}</span>}
                          </span>
                          {!favMode && a.id && <span className={`shrink-0 text-xs ${on ? "" : "text-mute"}`}>{on ? "선택됨" : "+ 필터"}</span>}
                        </button>
                        {a.id && <HeartButton on={fav.actors.has(a.n)} onClick={() => fav.toggleActor(a.n)} label={a.n} inverted={on} className="shrink-0" />}
                      </li>
                    );
                  })}
                </ul>
                {(() => {
                  const added = mine.has(s.id);
                  // 취소된 회차는 새로 담을 수 없어요. 이미 담아 둔 회차는 지울 수 있게 버튼을 그대로 둬요.
                  if (s.cancelled && !added) return <p className="mt-3 rounded-xl border border-line bg-bg py-2.5 text-center text-sm text-mute">취소된 회차라 내 일정에 담을 수 없어요.</p>;
                  return (
                    <button onClick={() => mine.toggle(s.id)} aria-pressed={added} aria-label={added ? "내 일정 삭제" : "내 일정 추가"}
                      className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold ${added ? "border-brand bg-hit text-brand" : "border-brand bg-brand text-onbrand"}`}>
                      {added ? <CalendarCheck size={16} aria-hidden /> : <CalendarPlus size={16} aria-hidden />}
                      {added ? "일정 추가됨 · 내 일정 삭제" : "내 일정 추가"}
                    </button>
                  );
                })()}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
