import type { SupabaseClient } from "@supabase/supabase-js";

export const CANCEL_NOTE_MAX = 500;

/**
 * 회차 하나의 취소 상태(DB 0023)만 바꿔요. note가 null이면 취소 해제, 글자(빈 글자 포함)면 취소 처리예요.
 * 회차 날짜·시간·캐스팅은 건드리지 않아요. 권한이 없으면 DB가 오류 없이 0줄만 고치므로, 실제로 고쳐졌는지 확인해요.
 */
export async function saveSessionCancel(db: SupabaseClient, sessionId: string, note: string | null): Promise<void> {
  const row = note === null ? { is_cancelled: false, cancel_note: null } : { is_cancelled: true, cancel_note: note.trim() || null };
  const { data, error } = await db.from("sessions").update(row).eq("id", sessionId).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("저장하지 못했어요. 회차가 이미 삭제됐거나 관리자 로그인이 풀렸을 수 있어요. 새로고침한 뒤 다시 시도해 주세요.");
}
