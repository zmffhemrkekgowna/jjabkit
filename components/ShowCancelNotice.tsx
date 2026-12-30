import type { Show } from "@/types/show";

/** 공연 상세 위쪽의 취소 안내. 취소된 공연에만 보여요. 사유·공지는 관리자가 적었을 때만 나와요(글자로만 그려요). */
export default function ShowCancelNotice({ show }: { show: Show }) {
  if (!show.cancelFrom) return null;
  const partial = show.sessions.some((s) => !s.cancelled); // 이미 올라간 회차가 있으면 언제부터 취소인지 알려 줘요
  return (
    <section aria-label="공연 취소 안내" data-testid="cancel-notice" className="jjk-cancel-box mx-4 mb-4 rounded-xl px-4 py-3">
      <p className="jjk-cancel-text text-sm font-bold">{partial ? `${show.cancelFrom.replace(/-/g, ".")} 공연부터 취소되었어요` : "취소된 공연이에요"}</p>
      {show.cancelNote && <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{show.cancelNote}</p>}
      <p className="mt-1 text-xs text-mute">취소 전 등록된 공연 정보와 캐스팅은 기록으로 남겨 두었어요. 환불·예매 변경은 예매처 공지를 확인해 주세요.</p>
    </section>
  );
}
