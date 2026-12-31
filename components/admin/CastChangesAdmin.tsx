"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pencil, Search, Trash2, X } from "lucide-react";
import type { Show } from "@/types/show";
import { DOW, fromKey, toKey } from "@/lib/casting";
import { castIds } from "@/lib/multiCast";
import { STATUS_LABEL, isClosingSoon, statusOf } from "@/lib/status";
import { StatusTag } from "@/components/ui/Tags";
import { useTodayKST } from "@/lib/useToday";
import { addCastChange, deleteCastChange, listCastChanges, restoreCastChange, updateCastChange, type CastChange } from "@/lib/db/castChanges";
import { Fld, Sec, btn, ghost, iconBtn, inp, useAdminRun } from "./shared";
import { LoadingInline } from "@/components/ui/Loading";

const dayLabel = (k: string) => { const d = fromKey(k); return `${k.slice(2).replace(/-/g, ".")} (${DOW[d.getDay()]})`; };

/**
 * 캐스팅 변경 관리. '회차 × 배역'마다 바뀐 배우를 등록해요(DB 0021 cast_changes).
 * 원래 캐스팅(회차 표)은 바꾸지 않아요. 사용자 화면은 이 목록을 덧씌워 바뀐 배우로 보여 주고(달력형은 ~~전~~→후, 날짜 옆 빨간 !),
 * 여기서 지우면 원래 캐스팅으로 돌아가요. 변경 후 배우는 그 배역에 등록된 배우 중에서만 골라요.
 */
export default function CastChangesAdmin({ shows }: { shows: Show[] }) {
  const { db, run } = useAdminRun();
  const today = useTodayKST();
  const [rows, setRows] = useState<CastChange[] | null | undefined>(undefined); // undefined=불러오는 중, null=0021 미적용
  const [editId, setEditId] = useState<string | null>(null);
  const [showId, setShowId] = useState("");
  const [query, setQuery] = useState(""); // 공연 검색어
  const [month, setMonth] = useState(""); // 날짜 달력에 보이는 달 'YYYY-MM'

  const [date, setDate] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [toId, setToId] = useState("");
  const [fromPick, setFromPick] = useState(""); // 한 배역에 여러 명인 회차에서 고른 '변경 전 배우'
  const [busy, setBusy] = useState(false);
  const [listShow, setListShow] = useState(""); // 목록 공연 거르기('' = 전체)
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => { try { setRows(await listCastChanges(db)); } catch { setRows([]); } }, [db]);
  useEffect(() => { void load(); }, [load]);

  // 공연 순서: 공연 중 → 개막 예정 → 종료(·일정 미정), 같은 상태는 이름순
  const showOpts = useMemo(() => {
    const rank = (s: Show) => { const st = statusOf(s, today); return st === "running" ? 0 : st === "upcoming" ? 1 : st === "ended" ? 2 : 3; };
    return [...shows].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "ko"));
  }, [shows, today]);
  // 공연 검색: 띄어쓰기·대소문자 무시, 상태와 상관없이 전부(공연 중·개막 예정·종료). 많아도 화면에는 20개까지만.
  const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
  const results = useMemo(() => { const q = norm(query); return q ? showOpts.filter((s) => norm(s.title).includes(q)) : []; }, [query, showOpts]);
  const show = shows.find((s) => s.id === showId);
  const dates = useMemo(() => (show ? [...new Set(show.sessions.map((s) => s.date))].sort() : []), [show]);
  const sessionsOn = useMemo(() => (show ? show.sessions.filter((s) => s.date === date).sort((a, b) => a.time.localeCompare(b.time)) : []), [show, date]);
  const session = sessionsOn.find((s) => s.id === sessionId);
  const role = show?.roles.find((r) => r.id === roleId);
  const curIds = session && role ? castIds(session, role.id) : [];
  const many = curIds.length > 1;
  const fromId = many ? (curIds.includes(fromPick) ? fromPick : "") : curIds[0] ?? "";
  const fromName = role?.actors.find((a) => a.id === fromId)?.n ?? "미정";
  const toOpts = role ? role.actors.filter((a) => !curIds.includes(a.id)) : [];
  const toName = role?.actors.find((a) => a.id === toId)?.n ?? "";
  const dup = rows?.find((c) => c.session_id === sessionId && c.role_id === roleId && c.id !== editId && (!many || c.from_member_id === fromId || c.to_member_id === toId));
  const problem = !show ? "공연을 고르세요." : !session ? "날짜와 회차를 고르세요." : !role ? "배역을 고르세요." : many && !fromId ? "여러 명 중 바뀌는 배우(변경 전)를 고르세요." : !toName ? "바뀐 배우를 고르세요."
    : dup ? many ? "이 배우의 변경이 이미 있거나, 바뀐 배우가 다른 변경에 이미 쓰였어요. 아래 목록에서 수정하세요." : "이 회차·배역에는 이미 등록된 변경이 있어요. 아래 목록에서 수정하세요." : "";

  const reset = () => { setEditId(null); setDate(""); setSessionId(""); setRoleId(""); setToId(""); setFromPick(""); };
  const pickShow = (id: string) => { setShowId(id); reset(); };
  const pickDate = (d: string) => {
    setDate(d); setToId("");
    const list = show ? show.sessions.filter((s) => s.date === d) : [];
    setSessionId(list.length === 1 ? list[0].id : "");
  };

  // 날짜 달력: 공연을 고르면 오늘 이후 첫 회차가 있는 달(없으면 마지막 회차의 달)을 보여 줘요
  const dateSet = useMemo(() => new Set(dates), [dates]);
  const changeDates = useMemo(() => {
    const ids = new Set((rows ?? []).map((c) => c.session_id));
    return new Set((show?.sessions ?? []).filter((x) => ids.has(x.id)).map((x) => x.date));
  }, [rows, show]);
  const defaultMonth = (list: string[]) => (list.find((d) => d >= today) ?? list[list.length - 1] ?? today).slice(0, 7);
  const choose = (sh: Show) => {
    pickShow(sh.id); setQuery("");
    setMonth(defaultMonth([...new Set(sh.sessions.map((x) => x.date))].sort()));
  };
  const firstMonth = dates[0]?.slice(0, 7) ?? "", lastMonth = dates[dates.length - 1]?.slice(0, 7) ?? "";
  const moveMonth = (n: number) => { const [y, m] = month.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
  const monthDays = useMemo(() => {
    if (!month) return [];
    const [y, m] = month.split("-").map(Number);
    const first = new Date(y, m - 1, 1), last = new Date(y, m, 0).getDate();
    return [...Array(first.getDay()).fill(null), ...Array.from({ length: last }, (_, i) => toKey(new Date(y, m - 1, i + 1)))] as (string | null)[];
  }, [month]);
  const roleHasChange = (rid: string) => !!rows?.some((c) => c.session_id === sessionId && c.role_id === rid && c.id !== editId);
  const save = async () => {
    if (problem || busy || !session || !role) return;
    setBusy(true);
    const v = { session_id: session.id, role_id: role.id, from_member_id: fromId || null, from_name: fromName, to_member_id: toId, to_name: toName };
    const ok = await run((d) => (editId ? updateCastChange(d, editId, v) : addCastChange(d, v)),
      `${dayLabel(session.date)} ${session.time} ${role.name}: ${fromName} → ${toName} ${editId ? "수정했어요" : "등록했어요"}.`,
      undefined, { shows: [showId] }); // 그 공연 상세 + 공연 목록 화면만 새로 만들어요
    if (ok) { setToId(""); setRoleId(""); setEditId(null); }
    setBusy(false); await load();
  };

  const edit = (c: CastChange) => {
    const sh = shows.find((s) => s.sessions.some((x) => x.id === c.session_id));
    const se = sh?.sessions.find((x) => x.id === c.session_id);
    if (!sh || !se) return;
    setShowId(sh.id); setQuery(""); setMonth(se.date.slice(0, 7)); setDate(se.date); setSessionId(se.id); setRoleId(c.role_id); setToId(c.to_member_id ?? ""); setFromPick(c.from_member_id ?? ""); setEditId(c.id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (c: CastChange, label: string) => {
    if (busy || !window.confirm(`이 캐스팅 변경을 삭제할까요?\n${label}\n삭제하면 달력에서도 변경 표시가 사라지고 원래 캐스팅으로 보여요.`)) return;
    setBusy(true);
    let removed: CastChange | null = null;
    const sid = sessionMap.get(c.session_id)?.show.id;
    await run(async (d) => { removed = await deleteCastChange(d, c.id); }, "캐스팅 변경을 삭제했어요.",
      async () => { if (removed) { await restoreCastChange(db, removed); await load(); } }, sid ? { shows: [sid] } : "all");
    if (editId === c.id) reset();
    setBusy(false); await load();
  };

  // 목록: 회차·공연 정보를 붙여서 날짜·시간순
  const sessionMap = useMemo(() => {
    const m = new Map<string, { show: Show; date: string; time: string }>();
    shows.forEach((sh) => sh.sessions.forEach((s) => m.set(s.id, { show: sh, date: s.date, time: s.time })));
    return m;
  }, [shows]);
  const listed = useMemo(() => (rows ?? [])
    .map((c) => ({ c, info: sessionMap.get(c.session_id) }))
    .filter((x): x is { c: CastChange; info: { show: Show; date: string; time: string } } => !!x.info)
    .filter((x) => !listShow || x.info.show.id === listShow)
    .filter((x) => showPast || x.info.date >= today)
    .sort((a, b) => (a.info.date + a.info.time).localeCompare(b.info.date + b.info.time) || a.info.show.title.localeCompare(b.info.show.title, "ko")),
  [rows, sessionMap, listShow, showPast, today]);
  const pastCount = (rows ?? []).filter((c) => { const i = sessionMap.get(c.session_id); return i && i.date < today && (!listShow || i.show.id === listShow); }).length;

  if (rows === null) {
    return (
      <Sec title="캐스팅 변경">
        <p className="text-sm leading-relaxed text-mute">DB에 <b>0021_cast_changes.sql</b> 이 아직 적용되지 않았어요. Supabase SQL Editor에서 실행한 뒤 이 화면을 새로고침해 주세요.</p>
      </Sec>
    );
  }

  return (
    <div className="space-y-4" data-testid="cast-changes">
      <Sec title={editId ? "캐스팅 변경 수정" : "캐스팅 변경 등록"} right={editId ? <button onClick={reset} className={ghost}>수정 취소</button> : undefined}>
        <p className="mb-3 text-xs leading-relaxed text-mute">
          회차의 원래 캐스팅은 그대로 두고, 바뀐 배우만 따로 등록해요. 사용자 달력에는 날짜 옆에 빨간 <b className="jjk-change">!</b>, 회차 카드에는 <s>원래 배우</s>→바뀐 배우로 보여요.
          배우 필터·오늘공연·내 일정은 바뀐 배우 기준이에요. 같은 날 여러 회차·여러 배역은 하나씩 따로 등록하세요.
        </p>
        {/* ① 공연: 검색 → 결과에서 고르기 → 고른 공연 표시(다른 공연으로 바꾸기) */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-mute">① 공연</p>
          {show ? (
            <div className="flex items-center gap-2 rounded-lg border border-brand bg-hit px-3 py-2" data-testid="picked-show">
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-bold text-ink">{show.title}</span>
                <span className="block text-xs text-mute">{(() => { const st = statusOf(show, today); return st ? STATUS_LABEL[st] : "일정 미정"; })()} · 회차 {show.sessions.length}개</span>
              </span>
              {!editId && <button onClick={() => { pickShow(""); setMonth(""); }} className="min-h-[44px] rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors sm:min-h-[38px] disabled:cursor-not-allowed disabled:opacity-40 border-line bg-card text-ink hover:border-brand hover:text-brand">다른 공연</button>}
            </div>
          ) : (
            <>
              <label className="relative block">
                <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} className={`${inp} min-h-[44px] pl-9 pr-9`} placeholder="공연명 검색 (공연 중·개막 예정·종료 모두)" aria-label="공연 검색" data-testid="show-search" maxLength={60} />
                {query && <button onClick={() => setQuery("")} aria-label="검색어 지우기" className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center text-mute hover:text-brand"><X size={16} /></button>}
              </label>
              {query.trim() && (
                results.length === 0 ? <p className="text-xs text-mute">‘{query.trim()}’와 일치하는 공연이 없어요.</p> : (
                  <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line" data-testid="show-results">
                    {results.slice(0, 20).map((sh) => {
                      const st = statusOf(sh, today);
                      return (
                        <li key={sh.id}>
                          <button onClick={() => choose(sh)} className="flex min-h-[44px] w-full items-center gap-2 px-3 py-2 text-left hover:bg-hit">
                            <span className="min-w-0 flex-1 break-words text-sm text-ink">{sh.title}</span>
                            <StatusTag status={st} closing={isClosingSoon(sh, today)} className="shrink-0" />
                          </button>
                        </li>
                      );
                    })}
                    {results.length > 20 && <li className="px-3 py-2 text-xs text-mute">{results.length - 20}개 더 있어요. 검색어를 더 입력하세요.</li>}
                  </ul>
                )
              )}
            </>
          )}
        </div>

        {/* ② 변경 날짜: 그 공연의 회차가 있는 날만 누를 수 있는 달력 */}
        {show && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium text-mute">② 변경 날짜 <span className="font-normal">(회차가 있는 날만 고를 수 있어요)</span></p>
            {dates.length === 0 ? <p className="text-sm text-mute">이 공연에는 등록된 회차가 없어요.</p> : (
              <div className="max-w-sm rounded-xl border border-line p-2" data-testid="date-picker">
                <div className="mb-1 flex items-center justify-between">
                  <button onClick={() => moveMonth(-1)} disabled={!!editId || month <= firstMonth} aria-label="이전 달" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-brand disabled:opacity-30"><ChevronLeft size={18} /></button>
                  <span className="text-sm font-bold tabular-nums">{month.replace("-", "년 ").replace(/년 0?/, "년 ")}월</span>
                  <button onClick={() => moveMonth(1)} disabled={!!editId || month >= lastMonth} aria-label="다음 달" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-mute hover:text-brand disabled:opacity-30"><ChevronRight size={18} /></button>
                </div>
                <div className="grid grid-cols-7 text-center text-[11px] text-mute">{DOW.map((d, i) => <span key={d} className={i === 0 ? "jjk-sun" : i === 6 ? "jjk-sat" : ""}>{d}</span>)}</div>
                <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label="변경 날짜 달력">
                  {monthDays.map((k, i) => {
                    if (!k) return <span key={`e${i}`} />;
                    const has = dateSet.has(k), on = k === date, dow = fromKey(k).getDay();
                    return (
                      <button key={k} onClick={() => pickDate(k)} disabled={!has || !!editId} aria-pressed={on} data-date={k}
                        aria-label={`${dayLabel(k)}${has ? "" : " 회차 없음"}${changeDates.has(k) ? ", 캐스팅 변경 있음" : ""}`}
                        className={`relative flex h-11 items-center justify-center rounded-lg text-sm tabular-nums ${on ? "bg-brand font-bold text-onbrand" : has ? `border border-line bg-card font-bold hover:border-brand ${dow === 0 ? "jjk-sun" : dow === 6 ? "jjk-sat" : "text-ink"}` : "text-mute opacity-35"}`}>
                        {Number(k.slice(8))}
                        {changeDates.has(k) && <span aria-hidden className={`absolute right-1 top-0.5 text-[11px] font-black ${on ? "text-onbrand" : "jjk-change"}`}>!</span>}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-mute">흰 칸 = 회차 있는 날 · <b className="jjk-change">!</b> = 이미 변경이 등록된 날</p>
              </div>
            )}
          </div>
        )}

        {/* ③ 회차: 고른 날짜의 회차만 */}
        {show && date && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium text-mute">③ 회차·시간 <span className="font-normal">({dayLabel(date)})</span></p>
            <div className="flex flex-wrap gap-2" data-testid="time-chips">
              {sessionsOn.map((x) => (
                <button key={x.id} onClick={() => { setSessionId(x.id); setToId(""); setFromPick(""); }} disabled={!!editId} aria-pressed={x.id === sessionId}
                  className={`min-h-[44px] rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors sm:min-h-[38px] disabled:cursor-not-allowed disabled:opacity-40 ${x.id === sessionId ? "border-brand bg-brand font-bold text-onbrand" : "border-line bg-card text-ink hover:border-brand hover:text-brand"}`}>{x.time}</button>
              ))}
            </div>
          </div>
        )}

        {/* ④ 배역: 고른 회차의 배역 */}
        {session && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium text-mute">④ 배역</p>
            <div className="flex flex-wrap gap-2" data-testid="role-chips">
              {(show?.roles ?? []).map((r) => (
                <button key={r.id} onClick={() => { setRoleId(r.id); setToId(""); setFromPick(""); }} disabled={!!editId} aria-pressed={r.id === roleId}
                  className={`min-h-[44px] rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors sm:min-h-[38px] disabled:cursor-not-allowed disabled:opacity-40 ${r.id === roleId ? "border-brand bg-brand font-bold text-onbrand" : "border-line bg-card text-ink hover:border-brand hover:text-brand"}`}>
                  {r.name}{roleHasChange(r.id) && <span className={r.id === roleId ? "" : "jjk-change"}> · 변경됨</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {role && session && (
        <div className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <Fld label={many ? "⑤ 변경 전 배우 (함께 출연하는 배우 중 선택)" : "⑤ 변경 전 배우 (원래 캐스팅, 자동)"}>
            {many ? (
              <select value={fromId} onChange={(e) => setFromPick(e.target.value)} className={inp} aria-label="변경 전 배우">
                <option value="">배우 선택</option>
                {curIds.map((id) => <option key={id} value={id}>{role.actors.find((a) => a.id === id)?.n ?? "미정"}</option>)}
              </select>
            ) : <span className={`${inp} block bg-bg text-mute`} data-testid="from-name">{fromName}</span>}
          </Fld>
          <ArrowRight aria-hidden size={18} className="hidden text-mute sm:mb-2.5 sm:block" />
          <Fld label="⑥ 변경 후 배우">
            <select value={toId} onChange={(e) => setToId(e.target.value)} className={inp} aria-label="변경 후 배우" disabled={!role || !session}>
              <option value="">배우 선택</option>
              {toOpts.map((a) => <option key={a.id} value={a.id}>{a.n}</option>)}
            </select>
          </Fld>
        </div>
        )}
        {role && session && toOpts.length === 0 && <p className="mt-2 text-xs text-mute">이 배역에는 바꿀 수 있는 다른 배우가 없어요. 먼저 공연 관리에서 배역에 배우를 추가하세요.</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={() => void save()} disabled={!!problem || busy} className={`${btn} min-h-[44px]`}>{editId ? "수정 저장" : "등록"}</button>
          {problem && (showId || editId) && <span className="text-xs text-mute">{problem}</span>}
        </div>
      </Sec>

      <Sec title="등록된 캐스팅 변경" right={<span className="text-xs text-mute">{rows === undefined ? "" : `${listed.length}건`}</span>}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select value={listShow} onChange={(e) => setListShow(e.target.value)} className={`${inp} w-auto max-w-full`} aria-label="목록 공연 거르기">
            <option value="">전체 공연</option>
            {showOpts.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
          <label className="inline-flex min-h-[44px] items-center gap-1.5 text-sm sm:min-h-0">
            <input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> 지난 날짜도 보기{pastCount > 0 && !showPast ? ` (${pastCount})` : ""}
          </label>
        </div>
        {rows === undefined ? <LoadingInline /> : listed.length === 0 ? (
          <p className="text-sm text-mute">{(rows ?? []).length ? "조건에 맞는 변경이 없어요." : "아직 등록된 캐스팅 변경이 없어요."}</p>
        ) : (
          <ul className="divide-y divide-line" data-testid="cast-change-list">
            {listed.map(({ c, info }) => {
              const r = info.show.roles.find((x) => x.id === c.role_id);
              const live = c.to_member_id && r?.actors.some((a) => a.id === c.to_member_id);
              const label = `${dayLabel(info.date)} ${info.time} · ${info.show.title} · ${r?.name ?? "배역"}: ${c.from_name || "미정"} → ${c.to_name}`;
              return (
                <li key={c.id} className={`flex items-start gap-2 py-2.5 ${editId === c.id ? "bg-hit" : ""} ${info.date < today ? "opacity-70" : ""}`}>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-bold tabular-nums">{dayLabel(info.date)} {info.time}</span>
                    <span className="block truncate text-xs text-mute">{info.show.title} · {r?.name ?? "(지워진 배역)"}</span>
                    <span className="mt-0.5 block break-words"><s className="text-mute">{c.from_name || "미정"}</s> → <b>{c.to_name}</b></span>
                    {!live && <span className="mt-0.5 block text-xs text-mute">변경 후 배우가 배역에서 지워져서 사용자 화면에는 표시되지 않아요.</span>}
                  </span>
                  <button onClick={() => edit(c)} aria-label={`수정: ${label}`} className={iconBtn}><Pencil size={16} /></button>
                  <button onClick={() => void remove(c, label)} aria-label={`삭제: ${label}`} className={iconBtn}><Trash2 size={16} /></button>
                </li>
              );
            })}
          </ul>
        )}
      </Sec>
    </div>
  );
}
