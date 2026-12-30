"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Show } from "@/types/show";
import { castNames, durationMin } from "./ics";
import type { WatchedRecord } from "./watched";

/**
 * 내 일정 자동 관극 완료 (2026-12)
 * - 내 일정에 담은 회차는 '공연이 끝난 시각'이 지나면 자동으로 관극 완료 기록이 생겨요(lib/watched.ts의 auto 기록).
 * - 끝난 시각 = 회차 날짜·시작 시간(Supabase sessions) + 공연 러닝타임(shows.runtime_text). 러닝타임을 못 읽으면 150분
 *   (내 일정 캘린더 파일과 같은 기준, lib/ics.ts durationMin). 시간이 없는 회차는 그날이 끝나면(다음 날 0시) 완료로 봐요.
 * - 타이머로 따로 돌리지 않아요. 마이페이지를 열거나 새로고침·재접속할 때 지금 시각과 비교해서 한 번에 반영해요.
 * - 사용자가 자동 완료를 되돌리면 그 회차는 '되돌림 목록'에 들어가 다시 자동 완료되지 않아요. 직접 '관극 완료로 표시'하면 목록에서 빠져요.
 */

/** 'YYYY-MM-DD' + 'HH:mm' + 분 → 끝나는 시각 'YYYY-MM-DD HH:mm'(KST 그대로 계산). 시간이 비었으면 다음 날 00:00 */
export function endAt(date: string, time: string, minutes: number): string {
  const [y, mo, d] = date.split("-").map(Number);
  const ok = /^\d{2}:\d{2}$/.test(time);
  const [h, mi] = ok ? time.split(":").map(Number) : [24, 0];
  const e = new Date(Date.UTC(y, mo - 1, d, h, mi + (ok ? minutes : 0)));
  return e.toISOString().slice(0, 16).replace("T", " ");
}

/** 공연이 끝났는지. now: 'YYYY-MM-DD HH:mm' (KST) */
export const hasEnded = (show: Pick<Show, "run">, s: { date: string; time: string }, now: string) => endAt(s.date, s.time, durationMin(show.run || "")) <= now;

/**
 * 자동으로 관극 완료할 회차 목록. ids: 내 일정 회차 id / skip: 사용자가 되돌린 회차 id.
 * 취소된 회차(공연 취소 관리)는 열리지 않은 공연이라 자동 완료하지 않아요.
 * 이미 기록이 있는지(중복)는 watched.applyAuto가 다시 확인해요.
 */
export function autoTargets(shows: Show[], ids: Set<string>, skip: Set<string>, now: string): Omit<WatchedRecord, "at" | "auto">[] {
  const out: Omit<WatchedRecord, "at" | "auto">[] = [];
  if (ids.size === 0) return out;
  for (const show of shows) for (const s of show.sessions) {
    if (!ids.has(s.id) || s.cancelled || skip.has(s.id) || !hasEnded(show, s, now)) continue;
    out.push({ show: show.title, showId: show.id, sessionId: s.id, date: s.date, time: s.time, actors: castNames(show, s), genre: show.genre });
  }
  return out;
}

/* ---- 되돌림 목록(자동 완료를 사용자가 취소한 회차 id). 이 브라우저에만 저장해요. ---- */
export const AUTO_SKIP_KEY = "jjabkit-watched-skip-v1";
let cache: Set<string> = new Set();
let loaded = false;
const subs = new Set<() => void>();
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(AUTO_SKIP_KEY) ?? "{}");
    cache = new Set(Array.isArray(v.sessions) ? v.sessions.filter((x: unknown): x is string => typeof x === "string").slice(0, 5000) : []);
  } catch { cache = new Set(); }
  loaded = true;
}
function commit(next: Set<string>) {
  cache = next;
  try { localStorage.setItem(AUTO_SKIP_KEY, JSON.stringify({ sessions: [...next] })); } catch { /* 저장 실패는 무시 */ }
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const EMPTY: Set<string> = new Set();

export function useAutoSkip() {
  const skip = useSyncExternalStore(subscribe, () => cache, () => EMPTY);
  useEffect(() => {
    if (!loaded) { load(); subs.forEach((f) => f()); }
    const onStorage = (e: StorageEvent) => { if (e.key === AUTO_SKIP_KEY) { load(); subs.forEach((f) => f()); } };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const add = useCallback((id: string) => { const c = readAutoSkip(); if (!c.has(id)) commit(new Set(c).add(id)); }, []);
  const remove = useCallback((id: string) => { const c = readAutoSkip(); if (c.has(id)) { const n = new Set(c); n.delete(id); commit(n); } }, []);
  return { skip, add, remove };
}
/** 저장된 되돌림 목록을 지금 바로 읽어요(아직 안 읽었으면 읽고). 자동 처리 직전에 써요. */
export function readAutoSkip(): Set<string> { if (!loaded) load(); return cache; }
