import { Star } from "lucide-react";
import { STATUS_LABEL, type ShowStatus } from "@/lib/status";

/** 상태는 개막일·종료일로 계산한 값이에요. 날짜가 비었거나 잘못돼 상태를 정할 수 없으면(null) '일정 미정'으로 보여요. closing이 true면 '공연 중'인 공연을 '폐막 임박'으로 보여요. cancelled가 true면(관리자가 취소 처리한 공연) 날짜 상태 대신 '공연 취소'로 보여요. */
export function StatusTag({ status, closing = false, cancelled = false, className = "" }: { status: ShowStatus | null; closing?: boolean; cancelled?: boolean; className?: string }) {
  if (cancelled) return <CancelTag className={className} />;
  const isClosing = closing && status === "running";
  const tone = isClosing ? "bg-[#c2410c] text-white" : status === "running" ? "bg-brand text-onbrand" : status === "upcoming" ? "bg-gold text-[var(--ongold)]" : status === "ended" ? "bg-mute text-bg" : "border border-line bg-card text-mute";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tone} ${className}`}>{isClosing ? "폐막 임박" : status ? STATUS_LABEL[status] : "일정 미정"}</span>;
}

/** 취소 표시. 공연 전체는 '공연 취소', 회차에는 '취소'로 써요(공연 취소 관리, DB 0023). */
export function CancelTag({ label = "공연 취소", className = "" }: { label?: string; className?: string }) {
  return <span className={`jjk-cancel-tag rounded-full px-2 py-0.5 text-xs font-bold ${className}`}>{label}</span>;
}

export function CurtainTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-xs font-medium text-[var(--ongold)]">
      <Star size={11} aria-hidden />커튼콜 데이
    </span>
  );
}

/** 공연 목록 공연명 옆 배지. NEW(초록): 등록 후 7일 / UPDATE(초록 테두리 — NEW와 같은 색, 모양으로 구분. 2026-12 사용자 요청으로 버건디에서 변경): 최근 7일 안에 일정이 바뀐 공연. lib/fresh.ts 참고 */
export function FreshBadge({ kind }: { kind: "new" | "update" }) {
  return kind === "new"
    ? <span className="ml-1.5 inline-block rounded bg-[var(--fresh)] px-1.5 py-0.5 align-[2px] text-[10px] font-extrabold leading-none tracking-wide text-[var(--onfresh)]" title="새로 올라온 공연">NEW</span>
    : <span className="ml-1.5 inline-block rounded border border-[var(--fresh)] bg-card px-1 py-[1px] align-[2px] text-[10px] font-extrabold leading-none tracking-wide text-[var(--fresh)]" title="최근 일정이 업데이트된 공연">UPDATE</span>;
}
