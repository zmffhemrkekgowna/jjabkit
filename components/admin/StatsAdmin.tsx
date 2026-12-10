"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ghost } from "./shared";
import { LoadingInline } from "@/components/ui/Loading";

interface Stats {
  today_date: string; today: number; yesterday: number; month: number; total: number;
  daily: { d: string; v: number }[]; // 최근 90일, 최신 날짜가 앞
  shows: { id: string; title: string | null; views: number }[]; // 조회 수 내림차순
}
const nf = (n: number) => n.toLocaleString("ko-KR");
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const dow = (d: string) => DOW[new Date(`${d}T00:00:00Z`).getUTCDay()];
const md = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}`;

function Tile({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-3">
      <p className="text-xs text-mute">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{nf(value)}</p>
      {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
    </div>
  );
}

/** 막대 그래프(외부 라이브러리 없이 SVG). 날짜는 오래된 것 → 최신 순. */
function Bars({ data, label }: { data: { d: string; v: number }[]; label: string }) {
  const W = 600, H = 150, padB = 18, top = 8;
  const max = Math.max(1, ...data.map((x) => x.v));
  const bw = W / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      <line x1="0" x2={W} y1={H - padB} y2={H - padB} stroke="currentColor" className="text-line" />
      {data.map((x, i) => {
        const h = x.v === 0 ? 0 : Math.max(2, ((H - padB - top) * x.v) / max);
        return (
          <g key={x.d}>
            <rect x={i * bw + bw * 0.12} y={H - padB - h} width={bw * 0.76} height={h} rx="1.5" fill="var(--brand)">
              <title>{`${x.d} (${dow(x.d)}) · ${nf(x.v)}회`}</title>
            </rect>
          </g>
        );
      })}
      <text x="0" y={H - 4} fontSize="11" fill="currentColor" className="text-mute">{md(data[0].d)}</text>
      <text x={W} y={H - 4} fontSize="11" textAnchor="end" fill="currentColor" className="text-mute">{md(data[data.length - 1].d)}</text>
      <text x={W} y="10" fontSize="11" textAnchor="end" fill="currentColor" className="text-mute">최대 {nf(max)}</text>
    </svg>
  );
}

function DailyStats() {
  const db = useMemo(() => createClient(), []);
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<7 | 30>(7);
  const [allDays, setAllDays] = useState(false);
  const [allShows, setAllShows] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    const { data, error } = await db.rpc("get_pageview_stats");
    if (error) {
      const missing = error.code === "PGRST202" || /could not find the function|does not exist/i.test(error.message);
      setErr(missing ? "통계 표가 아직 없어요. Supabase SQL Editor에서 0010_pageviews.sql을 한 번 실행해 주세요." : "통계를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      setStats(null);
    } else setStats(data as Stats);
    setLoading(false);
  }, [db]);
  useEffect(() => { void load(); }, [load]);

  const series = useMemo(() => (stats ? stats.daily.slice(0, range).reverse() : []), [stats, range]);
  const rangeSum = series.reduce((n, x) => n + x.v, 0);
  const days = stats ? (allDays ? stats.daily : stats.daily.slice(0, 14)) : [];
  const rank = stats ? (allShows ? stats.shows : stats.shows.slice(0, 10)) : [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-mute">페이지를 열 때마다 1회로 세요(한국 시간 기준). 순방문자는 &lsquo;월간 통계&rsquo; 탭에서 볼 수 있어요. 관리자 접속과 봇으로 보이는 요청은 제외해요.</p>
        <button onClick={() => void load()} disabled={loading} className={`${ghost} shrink-0 whitespace-nowrap`} aria-label="새로 고침"><RefreshCw size={14} aria-hidden className={loading ? "animate-spin" : ""} />새로 고침</button>
      </div>

      {err && <p role="alert" className="rounded-xl border border-brand bg-hit p-3 text-sm">{err}</p>}
      {loading && !stats && !err && <LoadingInline />}

      {stats && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="페이지뷰 요약">
            <Tile label="오늘 페이지뷰" value={stats.today} sub={stats.today_date} />
            <Tile label="어제 페이지뷰" value={stats.yesterday} />
            <Tile label="이번 달 누적" value={stats.month} sub={`${stats.today_date.slice(0, 4)}년 ${Number(stats.today_date.slice(5, 7))}월`} />
            <Tile label="전체 누적" value={stats.total} />
          </div>

          <div className="rounded-xl border border-line bg-card p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">페이지뷰 추이 <span className="font-normal text-mute">· 최근 {range}일 합계 {nf(rangeSum)}</span></h3>
              <div role="group" aria-label="기간" className="inline-flex overflow-hidden rounded-lg border border-line text-sm">
                {([7, 30] as const).map((n) => (
                  <button key={n} aria-pressed={range === n} onClick={() => setRange(n)} className={`min-h-[40px] px-3 font-medium ${range === n ? "bg-brand text-onbrand" : "bg-card text-mute"}`}>{n}일</button>
                ))}
              </div>
            </div>
            <Bars data={series} label={`최근 ${range}일 일별 페이지뷰 막대 그래프`} />
          </div>

          <div className="rounded-xl border border-line bg-card p-3">
            <h3 className="mb-2 text-sm font-bold">날짜별 페이지뷰</h3>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-mute"><tr><th scope="col" className="py-1 font-medium">날짜</th><th scope="col" className="py-1 text-right font-medium">페이지뷰</th></tr></thead>
              <tbody>
                {days.map((x) => (
                  <tr key={x.d} className="border-t border-line">
                    <td className="py-1.5">{x.d} <span className="text-mute">({dow(x.d)})</span>{x.d === stats.today_date && <span className="ml-1.5 rounded bg-hit px-1.5 py-0.5 text-xs font-bold text-brand">오늘</span>}</td>
                    <td className="py-1.5 text-right tabular-nums">{nf(x.v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {stats.daily.length > 14 && (
              <button onClick={() => setAllDays((v) => !v)} className={`${ghost} mt-2 w-full justify-center`}>{allDays ? "최근 14일만 보기" : `최근 ${stats.daily.length}일 모두 보기`}</button>
            )}
          </div>

          <div className="rounded-xl border border-line bg-card p-3">
            <h3 className="mb-2 text-sm font-bold">가장 많이 본 공연 {allShows ? "전체 순위" : "TOP 10"}</h3>
            {stats.shows.length === 0 ? <p className="text-sm text-mute">등록된 공연이 없어요.</p> : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-mute"><tr><th scope="col" className="w-10 py-1 font-medium">순위</th><th scope="col" className="py-1 font-medium">공연</th><th scope="col" className="py-1 text-right font-medium">조회 수</th></tr></thead>
                <tbody>
                  {rank.map((s, i) => (
                    <tr key={s.id} className="border-t border-line align-top">
                      <td className="py-1.5 tabular-nums text-mute">{i + 1}</td>
                      <td className="min-w-0 break-words py-1.5 pr-2 [overflow-wrap:anywhere]">{s.title ?? <span className="text-mute">삭제된 공연 ({s.id.slice(0, 8)})</span>}</td>
                      <td className="py-1.5 text-right tabular-nums">{nf(s.views)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {stats.shows.length > 10 && (
              <button onClick={() => setAllShows((v) => !v)} className={`${ghost} mt-2 w-full justify-center`}>{allShows ? "TOP 10만 보기" : `전체 ${stats.shows.length}개 공연 순위 보기`}</button>
            )}
            <p className="mt-2 text-xs text-mute">공연 상세 페이지를 연 횟수예요. 백업 복원으로 공연이 새로 만들어지면 이전 공연의 조회 수는 &lsquo;삭제된 공연&rsquo;으로 남아요.</p>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- 월간 통계 (0022) ---------------- */
interface MonthRow { month: string; pv: number; days: number; visitors: number | null; uv_since: string | null }
interface Monthly { today_date: string; pv_since: string; uv_since: string | null; months: MonthRow[] }
const ym = (m: string) => `${m.slice(0, 4)}년 ${Number(m.slice(5, 7))}월`;
const shortYm = (m: string) => `${m.slice(2, 4)}.${m.slice(5, 7)}`;
const lastDay = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
/** 순방문자: 기록이 시작되기 전 달은 null(집계 없음), 시작된 뒤 줄이 없는 달은 0 */
const uvOf = (r: MonthRow, uvStart: string | null): number | null =>
  r.visitors != null ? r.visitors : uvStart && r.month >= uvStart.slice(0, 7) ? 0 : null;
const avgOf = (r: MonthRow) => (r.days > 0 ? r.pv / r.days : null);
/** 전월 대비: 일평균 페이지뷰로 비교(진행 중인 달·일부만 집계한 달도 공정하게). 전월 집계가 7일 미만이면 비교 안 함 */
function changeOf(rows: MonthRow[], i: number): number | null {
  const cur = rows[i], prev = rows[i - 1];
  if (!cur || !prev || prev.days < 7 || cur.days < 1) return null;
  const a = avgOf(cur), b = avgOf(prev);
  return a == null || b == null || b === 0 ? null : ((a - b) / b) * 100;
}
const pct = (n: number | null) => (n == null ? "-" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);
const pctCls = (n: number | null) => (n == null ? "text-mute" : n > 0 ? "text-[var(--fresh)]" : n < 0 ? "text-brand" : "");
const partialNote = (r: MonthRow, today: string, pvSince: string) => {
  const notes: string[] = [];
  if (r.month === today.slice(0, 7)) notes.push(`${Number(today.slice(8))}일까지 진행 중`);
  if (r.month === pvSince.slice(0, 7) && pvSince.slice(8) !== "01") notes.push(`페이지뷰 ${Number(pvSince.slice(8))}일부터 집계`);
  return notes;
};

function MonthTile({ label, value, sub, cls = "" }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-3">
      <p className="text-xs text-mute">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${cls}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
    </div>
  );
}

/** 월별 막대(SVG). 값이 없는 달(집계 없음)은 막대 대신 '-' 표시. 고른 달은 진하게. */
function MonthBars({ rows, values, pick, label, unit, onPick }: { rows: MonthRow[]; values: (number | null)[]; pick: string; label: string; unit: string; onPick: (m: string) => void }) {
  const W = 360, H = 150, padB = 20, top = 18; // 휴대폰 폭(약 350px)에서 글자가 11px 안팎으로 보이게 좁은 좌표
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const bw = W / Math.max(rows.length, 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      <line x1="0" x2={W} y1={H - padB} y2={H - padB} stroke="currentColor" className="text-line" />
      {rows.map((r, i) => {
        const v = values[i], on = r.month === pick;
        const h = !v ? 0 : Math.max(2, ((H - padB - top) * v) / max);
        const x = i * bw;
        return (
          <g key={r.month} onClick={() => onPick(r.month)} className="cursor-pointer">
            <rect x={x} y={0} width={bw} height={H} fill="transparent" />
            {v == null ? <text x={x + bw / 2} y={H - padB - 4} fontSize="12" textAnchor="middle" fill="currentColor" className="text-mute">-</text>
              : <rect x={x + bw * 0.2} y={H - padB - h} width={bw * 0.6} height={h} rx="2" fill="var(--brand)" opacity={on ? 1 : 0.35}><title>{`${ym(r.month)} · ${nf(v)}${unit}`}</title></rect>}
            {v != null && <text x={x + bw / 2} y={H - padB - h - 4} fontSize="11" textAnchor="middle" fill="currentColor" className={on ? "" : "text-mute"}>{nf(v)}</text>}
            <text x={x + bw / 2} y={H - 6} fontSize="11" textAnchor="middle" fill="currentColor" className={on ? "font-bold" : "text-mute"}>{shortYm(r.month)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function MonthlyStats() {
  const db = useMemo(() => createClient(), []);
  const [data, setData] = useState<Monthly | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pick, setPick] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    const { data: d, error } = await db.rpc("get_monthly_stats");
    if (error) {
      const missing = error.code === "PGRST202" || /could not find the function|does not exist/i.test(error.message);
      setErr(missing ? "월간 통계 표가 아직 없어요. Supabase SQL Editor에서 0022_monthly_visitors.sql을 한 번 실행해 주세요." : "통계를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      setData(null);
    } else {
      const m = d as Monthly;
      setData(m);
      setPick((p) => (p && m.months.some((r) => r.month === p) ? p : m.months[m.months.length - 1]?.month ?? ""));
    }
    setLoading(false);
  }, [db]);
  useEffect(() => { void load(); }, [load]);

  const rows = data?.months ?? [];
  const idx = rows.findIndex((r) => r.month === pick);
  const cur = rows[idx];
  const years = [...new Set(rows.map((r) => r.month.slice(0, 4)))];
  const recent = rows.slice(-12); // 그래프는 최근 12개월
  const uvStart = data?.uv_since ?? null;
  const go = (n: number) => { const r = rows[idx + n]; if (r) setPick(r.month); };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-mute">한국 시간 달력 기준(1일~말일). <b>순방문자</b>는 그 달에 처음 들어온 브라우저 수예요(같은 사람도 기기·브라우저가 다르면 따로 세요). 서버에는 식별값을 저장하지 않아요. 순방문자는 {uvStart ? `${uvStart.slice(0, 4)}.${uvStart.slice(5, 7)}.${uvStart.slice(8)}` : "0022 적용 후"}부터 집계했고, 그 전 달은 &lsquo;집계 없음&rsquo;이에요.</p>
        <button onClick={() => void load()} disabled={loading} className={`${ghost} shrink-0 whitespace-nowrap`} aria-label="새로 고침"><RefreshCw size={14} aria-hidden className={loading ? "animate-spin" : ""} />새로 고침</button>
      </div>
      {err && <p role="alert" className="rounded-xl border border-brand bg-hit p-3 text-sm">{err}</p>}
      {loading && !data && !err && <LoadingInline />}

      {data && cur && (
        <>
          <div className="flex flex-wrap items-center gap-2" data-testid="month-picker">
            <button onClick={() => go(-1)} disabled={idx <= 0} aria-label="이전 달" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-mute hover:text-brand disabled:opacity-30"><ChevronLeft size={18} /></button>
            <select aria-label="연도" value={cur.month.slice(0, 4)} className="min-h-[44px] rounded-lg border border-line bg-card px-2 text-sm font-bold"
              onChange={(e) => { const y = e.target.value; const same = rows.find((r) => r.month === `${y}-${cur.month.slice(5)}`); setPick((same ?? rows.filter((r) => r.month.startsWith(y)).slice(-1)[0]).month); }}>
              {years.map((y) => <option key={y} value={y}>{y}년</option>)}
            </select>
            <select aria-label="월" value={cur.month} onChange={(e) => setPick(e.target.value)} className="min-h-[44px] rounded-lg border border-line bg-card px-2 text-sm font-bold">
              {rows.filter((r) => r.month.startsWith(cur.month.slice(0, 4))).map((r) => <option key={r.month} value={r.month}>{Number(r.month.slice(5))}월</option>)}
            </select>
            <button onClick={() => go(1)} disabled={idx >= rows.length - 1} aria-label="다음 달" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-mute hover:text-brand disabled:opacity-30"><ChevronRight size={18} /></button>
            <span className="text-xs text-mute">{partialNote(cur, data.today_date, data.pv_since).join(" · ")}</span>
          </div>

          {(() => {
            const uv = uvOf(cur, uvStart), avg = avgOf(cur), ch = changeOf(rows, idx);
            const thisMonth = cur.month === data.today_date.slice(0, 7);
            return (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="월간 요약">
                <MonthTile label={`${thisMonth ? "이번 달" : ym(cur.month)} 페이지뷰`} value={nf(cur.pv)} sub={ym(cur.month)} />
                <MonthTile label={`${thisMonth ? "이번 달" : ym(cur.month)} 순방문자`} value={uv == null ? "집계 없음" : nf(uv)} cls={uv == null ? "text-base text-mute" : ""}
                  sub={uv != null && cur.uv_since && cur.uv_since.slice(8) !== "01" ? `${Number(cur.uv_since.slice(8))}일부터 집계` : undefined} />
                <MonthTile label="일평균 페이지뷰" value={avg == null ? "-" : nf(Math.round(avg))} sub={`${cur.days}일 / ${lastDay(cur.month)}일 집계`} />
                <MonthTile label="전월 대비" value={pct(ch)} cls={pctCls(ch)} sub={ch == null ? (idx === 0 ? "전월 집계 없음" : "전월 집계 7일 미만") : "일평균 페이지뷰 기준"} />
              </div>
            );
          })()}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-card p-3">
              <h3 className="mb-2 text-sm font-bold">월별 페이지뷰 추이 <span className="font-normal text-mute">· 최근 {recent.length}개월</span></h3>
              <MonthBars rows={recent} values={recent.map((r) => r.pv)} pick={pick} unit="회" label="월별 페이지뷰 막대 그래프" onPick={setPick} />
            </div>
            <div className="rounded-xl border border-line bg-card p-3">
              <h3 className="mb-2 text-sm font-bold">월별 순방문자 추이 <span className="font-normal text-mute">· &lsquo;-&rsquo; = 집계 없음</span></h3>
              <MonthBars rows={recent} values={recent.map((r) => uvOf(r, uvStart))} pick={pick} unit="명" label="월별 순방문자 막대 그래프" onPick={setPick} />
            </div>
          </div>

          <div className="rounded-xl border border-line bg-card p-3">
            <h3 className="mb-2 text-sm font-bold">월별 상세</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] sm:text-sm" data-testid="monthly-table">
                <thead className="text-left text-xs text-mute">
                  <tr><th scope="col" className="py-1 font-medium">월</th><th scope="col" className="py-1 text-right font-medium">페이지뷰</th><th scope="col" className="py-1 text-right font-medium">순방문자</th><th scope="col" className="py-1 text-right font-medium">일평균</th><th scope="col" className="py-1 text-right font-medium">전월비</th></tr>
                </thead>
                <tbody>
                  {[...rows].map((r, i) => ({ r, i })).reverse().map(({ r, i }) => {
                    const uv = uvOf(r, uvStart), avg = avgOf(r), ch = changeOf(rows, i), notes = partialNote(r, data.today_date, data.pv_since);
                    return (
                      <tr key={r.month} onClick={() => setPick(r.month)} className={`cursor-pointer border-t border-line align-top ${r.month === pick ? "bg-hit" : ""}`}>
                        <td className="py-1.5 pr-2"><span className="font-medium">{ym(r.month)}</span>{notes.length > 0 && <span className="block text-[11px] text-mute">{notes.join(" · ")}</span>}</td>
                        <td className="py-1.5 text-right tabular-nums">{nf(r.pv)}</td>
                        <td className="py-1.5 text-right tabular-nums">{uv == null ? <span className="text-xs text-mute">집계 없음</span> : nf(uv)}</td>
                        <td className="py-1.5 text-right tabular-nums">{avg == null ? "-" : nf(Math.round(avg))}</td>
                        <td className={`py-1.5 text-right tabular-nums ${pctCls(ch)}`}>{pct(ch)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-mute">일평균 = 그 달 페이지뷰 ÷ 실제로 집계한 날 수. 전월 대비는 일평균 페이지뷰로 비교해요(진행 중인 달도 공정하게). 순방문자는 과거 페이지뷰로 바꿔 계산하지 않아요.</p>
          </div>
        </>
      )}
    </div>
  );
}

/** 방문자 통계: 일간 / 월간 탭 */
export default function StatsAdmin() {
  const [tab, setTab] = useState<"daily" | "monthly">("daily");
  return (
    <section aria-label="방문자 통계" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">방문자 통계</h2>
        <div className="jjk-seg" role="group" aria-label="통계 종류">
          <button aria-pressed={tab === "daily"} onClick={() => setTab("daily")} className="jjk-seg-item min-h-[40px]">일간 통계</button>
          <button aria-pressed={tab === "monthly"} onClick={() => setTab("monthly")} className="jjk-seg-item min-h-[40px]">월간 통계</button>
        </div>
      </div>
      {tab === "daily" ? <DailyStats /> : <MonthlyStats />}
    </section>
  );
}
