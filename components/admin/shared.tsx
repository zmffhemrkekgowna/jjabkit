"use client";

import { useEffect, useMemo, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { useAdminReload } from "./reload";
import { refreshPublicPages, setAfterPublicRefresh, type RefreshScope } from "@/lib/publicRefresh";

export const inp = "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm";
export const btn = "inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-onbrand disabled:opacity-50";
export const ghost = "inline-flex min-h-[44px] items-center gap-1 sm:min-h-0 rounded-lg border border-line px-3 py-2 text-sm font-medium hover:border-brand";
export const iconBtn = "inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-line p-2 text-mute hover:text-brand sm:min-h-0 sm:min-w-0";
export const PALETTES = ["#1c2b4a,#3b1d4f,#8B1E3F", "#0d1b2a,#7a1f2b,#e0a526", "#240046,#7b2cbf,#ff6ec7", "#1b1b1b,#2f3e46,#84a98c", "#2d1e12,#5c4033,#b08968"];

/** DB 작업을 실행하고, 성공하면 관리자 데이터를 다시 불러와요(브라우저에서 직접). 실패하면 안내 문구를 띄워요. */
/** undo를 주면 성공 알림에 '실행 취소' 버튼이 붙어요(몇 초 동안). */
/** scope: 사용자 화면을 어디까지 새로 만들지(lib/publicRefresh.ts). 안 주면 useAdminRun의 기본 범위(보통 전체). */
export type Run = (fn: (db: SupabaseClient) => Promise<unknown>, okMsg?: string | ((result: unknown) => string), undo?: () => Promise<unknown> | void, scope?: RefreshScope) => Promise<boolean>;
export type Notify = (msg: string) => void;

/** 관리자 화면 공통: DB 클라이언트, 저장 실행기(run), 안내 문구(msg). */
export const TOAST_EVENT = "admin-toast";
/** 화면 아래쪽에 잠깐 떴다 사라지는 알림. 관리자 화면 어디서든 부를 수 있어요. */
export interface ToastAction { label: string; onClick: () => void | Promise<unknown> }
export const showToast = (message: string, kind: "ok" | "error" = "ok", action?: ToastAction) => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message, kind, action } }));
};
export const undoAction = (undo: () => Promise<unknown> | void): ToastAction => ({ label: "실행 취소", onClick: undo });

export { refreshPublicPages, flushPublicRefresh, type RefreshScope } from "@/lib/publicRefresh";

/**
 * defaultScope: 이 화면에서 저장했을 때 새로 만들 사용자 화면 범위. 함수로 주면 저장하는 그 순간 값을 써요.
 * 기본은 "all"(전체) — 공연 하나에만 해당하는 화면(공연 관리·캐스팅 변경)만 { shows: [id] }로 좁혀요.
 */
export function useAdminRun(defaultScope: RefreshScope | (() => RefreshScope) = "all") {
  const router = useRouter();
  const reloadData = useAdminReload();
  const db = useMemo(() => createClient(), []);
  const [msg, setMsg] = useState("");
  // 저장 후 관리자 화면 데이터 다시 읽기: 브라우저가 직접 읽어요(서버 CPU 안 씀). 제공자 밖에서는 예전처럼 router.refresh.
  const reload = () => { if (reloadData) void reloadData(); else router.refresh(); };
  // 사용자 화면 갱신을 보낸 뒤에는 이 브라우저에 남아 있는 예전 사용자 화면(미리 받아 둔 페이지)을 비워요.
  // 관리자 화면에서 사용자 화면으로 넘어갔을 때 바뀐 내용이 바로 보이게 하려는 거예요(저장 묶음마다 한 번).
  useEffect(() => { setAfterPublicRefresh(() => router.refresh()); }, [router]);
  const run: Run = async (fn, okMsg, undo, scope) => {
    const sc: RefreshScope = scope ?? (typeof defaultScope === "function" ? defaultScope() : defaultScope);
    try {
      const r = await fn(db); const ok = typeof okMsg === "function" ? okMsg(r) : okMsg; setMsg(ok ?? "");
      // 실행 취소도 사용자 화면에 반영되도록 감싸요.
      const undoAndRefresh = undo ? async () => { await undo(); refreshPublicPages(sc); reload(); } : undefined;
      if (ok) showToast(ok, "ok", undoAndRefresh ? undoAction(undoAndRefresh) : undefined);
      refreshPublicPages(sc); reload(); return true;
    }
    catch (e) {
      // 여러 건을 저장하다 중간에 실패해도 앞부분은 이미 저장됐을 수 있어서, 사용자 화면 갱신은 예약해 둬요.
      refreshPublicPages(sc);
      const m = friendly(e); setMsg(m); showToast(m, "error"); return false;
    }
  };
  return { db, run, msg, setMsg };
}

export function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/Could not find the function public\.(delete_sessions|bulk_update_sessions|restore_sessions|delete_show_bundle|restore_show_bundle)|function public\.(delete_sessions|bulk_update_sessions|restore_sessions|delete_show_bundle|restore_show_bundle).* does not exist/i.test(m)) return "DB에 0008_atomic_admin_ops.sql 이 아직 적용되지 않았어요. DEPLOY.md의 순서대로 SQL을 실행해 주세요.";
  if (/p_events/i.test(m) && /not find|does not exist/i.test(m)) return "DB에 0015_event_import_show_colors.sql 이 아직 적용되지 않았어요. 이벤트를 등록하려면 Supabase SQL Editor에서 실행한 뒤 다시 시도해 주세요. (아무것도 등록되지 않았어요)";
  if (/event show not found/i.test(m)) return "이벤트를 붙일 공연을 찾지 못했어요. 화면을 새로고침한 뒤 다시 시도해 주세요. (아무것도 등록되지 않았어요)";
  if (/invalid event link/i.test(m)) return "이벤트 공지 링크 형식이 올바르지 않아 등록하지 않았어요(http:// 또는 https://로 시작, 공백 없이 500자 이내). 미리보기에서 링크를 고쳐 주세요. (아무것도 등록되지 않았어요)";
  if (/invalid event|too many events|events table not found/i.test(m)) return "이벤트 내용에 문제가 있어 등록하지 않았어요(이름이 비었거나 기간이 잘못됐거나 한 번에 2000개를 넘었어요). 미리보기의 안내를 확인해 주세요. (아무것도 등록되지 않았어요)";
  if (/function public\.import_schedule|import_schedule.*(does not exist|not find)|relation .*schedule_imports.* does not exist|could not find the table .*schedule_imports/i.test(m)) return "DB에 0014_schedule_import.sql 이 아직 적용되지 않았어요. Supabase SQL Editor에서 실행한 뒤 다시 시도해 주세요. (아무것도 등록되지 않았어요)";
  if (/(rename_actor|undo_actor_rename|actor_renames)/i.test(m) && /does not exist|not find|schema cache/i.test(m)) return "DB에 0017_actor_rename.sql 이 아직 적용되지 않았어요. Supabase SQL Editor에서 실행한 뒤 다시 시도해 주세요. (아무것도 바뀌지 않았어요)";
  if (/cast_changes/i.test(m) && /does not exist|not find|schema cache/i.test(m)) return "DB에 0021_cast_changes.sql 이 아직 적용되지 않았어요. Supabase SQL Editor에서 실행한 뒤 다시 시도해 주세요. (아무것도 바뀌지 않았어요)";
  if (/is_cancelled|cancel_note/i.test(m) && /does not exist|not find|schema cache/i.test(m)) return "DB에 0023_session_cancel.sql 이 아직 적용되지 않았어요. 적용한 뒤 다시 시도해 주세요. (아무것도 바뀌지 않았어요)";
  if (/cast_changes_session_id_role_id_key|cast_changes_session_role_from_key/i.test(m)) return "이 회차·배역에는 이미 등록된 캐스팅 변경이 있어요. 목록에서 수정해 주세요.";
  if (/too many sessions/i.test(m)) return "한 번에 등록할 수 있는 회차는 5000개까지예요. 파일을 나눠 올려 주세요. (아무것도 등록되지 않았어요)";
  if (/sessions not found|session not found/i.test(m)) return "선택한 회차 중 이미 없어진 것이 있어요. 화면을 새로고침한 뒤 다시 시도해 주세요. (아무것도 바뀌지 않았어요)";
  if (/different show/i.test(m)) return "다른 공연의 배역은 이 회차에 연결할 수 없어요.";
  if (/session_cast_member_once/i.test(m)) return "같은 배우가 한 배역에 두 번 들어갔어요. 한 번만 남겨 주세요. (아무것도 바뀌지 않았어요)";
  if (/duplicate key|unique/i.test(m)) return "같은 날짜·시간의 회차가 이미 있어요.";
  if (/row-level security|permission denied/i.test(m)) return "권한이 없어요. 관리자 계정으로 로그인했는지 확인해 주세요.";
  if (/relation .*(events|popups).* does not exist|could not find the table .*(events|popups)/i.test(m)) return "DB에 0004_events_popups.sql 이 아직 적용되지 않았어요. DEPLOY.md를 확인해 주세요.";
  if (/schedule_color|shows_schedule_color_check/i.test(m)) return "DB에 0009_show_color.sql 이 아직 적용되지 않았어요. 스케줄 색을 저장하려면 DEPLOY.md의 순서대로 SQL을 실행해 주세요. (다른 공연 정보는 그대로 저장돼요)";
  if (/image_only|popups_image_only_check/i.test(m)) return "DB에 0013_popup_image_only.sql 이 아직 적용되지 않았어요. '이미지만 표시'를 저장하려면 Supabase SQL Editor에서 실행해 주세요. (기존 팝업은 그대로예요)";
  if (/events_scope_check|events_session_keys_check|session_keys|column .*scope/i.test(m)) return "DB에 0011_event_scope.sql 이 아직 적용되지 않았어요. 전체 회차·특정 회차 이벤트를 저장하려면 Supabase SQL Editor에서 실행해 주세요. (기존 이벤트는 그대로예요)";
  if (/column .*color.*|could not find the .color. column/i.test(m)) return "DB에 0006_event_color.sql 이 아직 적용되지 않았어요. DEPLOY.md를 확인해 주세요.";
  if (/relation .*site_pages.* does not exist|could not find the table .*site_pages/i.test(m)) return "DB에 0005_site_pages.sql 이 아직 적용되지 않았어요. DEPLOY.md를 확인해 주세요.";
  if (/site_pages_slug_check|violates check constraint .*site_pages/i.test(m)) return "DB에 0007_site_pages_custom.sql 이 아직 적용되지 않았어요. 새 안내 페이지를 만들려면 DEPLOY.md의 순서대로 SQL을 실행해 주세요.";
  if (/relation .*notices.* does not exist|import_shows/i.test(m) && /does not exist|not find/i.test(m)) return "DB에 0003_notices_backup.sql 이 아직 적용되지 않았어요. DEPLOY.md를 확인해 주세요.";
  if (/invalid backup/i.test(m)) return `백업 내용에 문제가 있어요: ${m.replace(/^.*invalid backup: /i, "")}`;
  return m;
}

export function Sec({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-bold">{title}</h2>{right}</div>
      {children}
    </section>
  );
}

export function Fld({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block text-xs font-medium text-mute ${className}`}>
      {label}<span className="mt-1 block text-ink">{children}</span>
    </label>
  );
}

/** 입력을 마치고 포커스를 벗어나거나 Enter를 눌렀을 때만 저장해요. (키를 누를 때마다 DB를 호출하지 않아요) */
export function TextInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur" | "onKeyDown">) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  return (
    <input
      {...rest} value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v !== value) onCommit(v); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    />
  );
}
