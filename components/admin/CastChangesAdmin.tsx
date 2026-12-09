"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Pencil, Trash2 } from "lucide-react";
import type { Show } from "@/types/show";
import { DOW, fromKey } from "@/lib/casting";
import { STATUS_LABEL, statusOf } from "@/lib/status";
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
  const [date, setDate] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [roleId, setRoleId] = useState("");
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);
  const [listShow, setListShow] = useState(""); // 목록 공연 거르기('' = 전체)
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => { try { setRows(await listCastChanges(db)); } catch { setRows([]); } }, [db]);
  useEffect(() => { void load(); }, [load]);

  // 공연 고르기: 공연 중·개막 예정을 먼저, 이름순
  const showOpts = useMemo(() => {
    const rank = (s: Show) => { const st = statusOf(s, today); return st === "running" ? 0 : st === "upcoming" ? 1 : 2; };
    return [...shows].filter((s) => s.sessions.length > 0).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "ko"));
  }, [shows, today]);
  const show = shows.find((s) => s.id === showId);
  const dates = useMemo(() => (show ? [...new Set(show.sessions.map((s) => s.date))].sort() : []), [show]);
  const sessionsOn = useMemo(() => (show ? show.sessions.filter((s) => s.date === date).sort((a, b) => a.time.localeCompare(b.time)) : []), [show, date]);
  const session = sessionsOn.find((s) => s.id === sessionId);
  const role = show?.roles.find((r) => r.id === roleId);
  const fromId = session && role ? session.cast[role.id] ?? "" : "";
  const fromName = role?.actors.find((a) => a.id === fromId)?.n ?? "미정";
  const toOpts = role ? role.actors.filter((a) => a.id !== fromId) : [];
  const toName = role?.actors.find((a) => a.id === toId)?.n ?? "";
  const dup = rows?.find((c) => c.session_id === sessionId && c.role_id === roleId && c.id !== editId);
  const problem = !show ? "공연을 고르세요." : !session ? "날짜와 회차를 고르세요." : !role ? "배역을 고르세요." : !toName ? "바뀐 배우를 고르세요."
    : dup ? "이 회차·배역에는 이미 등록된 변경이 있어요. 아래 목록에서 수정하세요." : "";

  const reset = () => { setEditId(null); setDate(""); setSessionId(""); setRoleId(""); setToId(""); };
  const pickShow = (id: string) => { setShowId(id); reset(); };
  const pickDate = (d: string) => {
    setDate(d); setToId("");
    const list = show ? show.sessions.filter((s) => s.date === d) : [];
    setSessionId(list.length === 1 ? list[0].id : "");
  };

  // 이 공연·날짜를 처음 고를 때 가장 가까운 앞날을 보여 주려고 날짜 목록에서 오늘 이후를 먼저 표시해요
  const dateOpts = useMemo(() => { const up = dates.filter((d) => d >= today); return [...up, ...dates.filter((d) => d < today).reverse()]; }, [dates, today]);

  const save = async () => {
    if (problem || busy || !session || !role) return;
    setBusy(true);
    const v = { session_id: session.id, role_id: role.id, from_member_id: fromId || null, from_name: fromName, to_member_id: toId, to_name: toName };
    const ok = await run((d) => (editId ? updateCastChange(d, editId, v) : addCastChange(d, v)),
      `${dayLabel(session.date)} ${session.time} ${role.name}: ${fromName} → ${toName} ${editId ? "수정했어요" : "등록했어요"}.`);
    if (ok) { setToId(""); setRoleId(""); setEditId(null); }
    setBusy(false); await load();
  };

  const edit = (c: CastChange) => {
    const sh = shows.find((s) => s.sessions.some((x) => x.id === c.session_id));
    const se = sh?.sessions.find((x) => x.id === c.session_id);
    if (!sh || !se) return;
    setShowId(sh.id); setDate(se.date); setSessionId(se.id); setRoleId(c.role_id); setToId(c.to_member_id ?? ""); setEditId(c.id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (c: CastChange, label: string) => {
    if (busy || !window.confirm(`이 캐스팅 변경을 삭제할까요?\n${label}\n삭제하면 달력에서도 변경 표시가 사라지고 원래 캐스팅으로 보여요.`)) return;
    setBusy(true);
    let removed: CastChange | null = null;
    await run(async (d) => { removed = await deleteCastChange(d, c.id); }, "캐스팅 변경을 삭제했어요.",
      async () => { if (removed) { await restoreCastChange(db, removed); await load(); } });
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Fld label="① 공연">
            <select value={showId} onChange={(e) => pickShow(e.target.value)} className={inp} aria-label="공연" disabled={!!editId}>
              <option value="">공연 선택</option>
              {showOpts.map((s) => { const st = statusOf(s, today); return <option key={s.id} value={s.id}>{s.title}{st ? ` · ${STATUS_LABEL[st]}` : ""}</option>; })}
            </select>
          </Fld>
          <Fld label="② 변경 날짜">
            <select value={date} onChange={(e) => pickDate(e.target.value)} className={inp} aria-label="변경 날짜" disabled={!show || !!editId}>
              <option value="">날짜 선택</option>
              {dateOpts.map((d) => <option key={d} value={d}>{dayLabel(d)}{d < today ? " · 지난 날짜" : ""}</option>)}
            </select>
          </Fld>
          <Fld label="③ 회차·시간">
            <select value={sessionId} onChange={(e) => { setSessionId(e.target.value); setToId(""); }} className={inp} aria-label="회차 시간" disabled={!date || !!editId}>
              <option value="">회차 선택</option>
              {sessionsOn.map((s) => <option key={s.id} value={s.id}>{s.time}</option>)}
            </select>
          </Fld>
          <Fld label="④ 배역">
            <select value={roleId} onChange={(e) => { setRoleId(e.target.value); setToId(""); }} className={inp} aria-label="배역" disabled={!session || !!editId}>
              <option value="">배역 선택</option>
              {(show?.roles ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Fld>
        </div>
        <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <Fld label="⑤ 변경 전 배우 (원래 캐스팅, 자동)">
            <span className={`${inp} block bg-bg text-mute`} data-testid="from-name">{role && session ? fromName : "—"}</span>
          </Fld>
          <ArrowRight aria-hidden size={18} className="hidden text-mute sm:mb-2.5 sm:block" />
          <Fld label="⑥ 변경 후 배우">
            <select value={toId} onChange={(e) => setToId(e.target.value)} className={inp} aria-label="변경 후 배우" disabled={!role || !session}>
              <option value="">배우 선택</option>
              {toOpts.map((a) => <option key={a.id} value={a.id}>{a.n}</option>)}
            </select>
          </Fld>
        </div>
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
