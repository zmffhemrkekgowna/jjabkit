import type { SupabaseClient } from "@supabase/supabase-js";

/** 공연 취소 상태(DB 0023). from이 비어 있으면 정상 공연이에요. 공연 정보·회차·캐스팅은 건드리지 않아요. */
export interface CancelInput { from: string; note: string }
export const CANCEL_NOTE_MAX = 500;

/** 취소 처리·내용 수정·해제. 권한이 없으면 DB가 오류 없이 0줄만 고치므로, 실제로 고쳐졌는지 확인해요. */
export async function saveShowCancel(db: SupabaseClient, showId: string, v: CancelInput | null): Promise<void> {
  const row = v ? { cancelled_from: v.from, cancel_note: v.note.trim() || null } : { cancelled_from: null, cancel_note: null };
  const { data, error } = await db.from("shows").update(row).eq("id", showId).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("저장하지 못했어요. 공연이 이미 삭제됐거나 관리자 로그인이 풀렸을 수 있어요. 새로고침한 뒤 다시 시도해 주세요.");
}
