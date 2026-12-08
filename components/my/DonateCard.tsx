import { Coffee } from "lucide-react";
import { DONATE_MIN_WON, DONATE_URL } from "@/lib/donate";
import { isHttpUrl } from "@/lib/period";

/** 마이페이지 맨 아래의 아주 작은 운영비 후원 링크. 링크가 없으면 아무것도 그리지 않아요. */
export default function DonateCard() {
  if (!isHttpUrl(DONATE_URL)) return null;
  return (
    <p className="mt-8 px-4 text-center text-[11px] text-mute">
      <a href={DONATE_URL} target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-1 underline-offset-2 hover:text-brand hover:underline">
        <Coffee size={11} aria-hidden />운영비 후원하기 · {DONATE_MIN_WON.toLocaleString("ko-KR")}원부터 (카카오페이)
      </a>
    </p>
  );
}
