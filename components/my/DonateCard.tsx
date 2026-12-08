"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Coffee, X } from "lucide-react";
import { DONATE_MIN_WON, DONATE_QR_SRC, DONATE_URL } from "@/lib/donate";
import { isHttpUrl } from "@/lib/period";

/** 휴대폰·태블릿이면 true. 카카오페이 송금 링크는 휴대폰에서만 열려서, 컴퓨터에서는 QR을 보여줘요. */
function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)); // iPadOS 데스크톱 모드
}

/** 마이페이지 맨 아래의 아주 작은 운영비 후원 링크. 링크가 없으면 아무것도 그리지 않아요. */
export default function DonateCard() {
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    if (!qrOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setQrOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [qrOpen]);

  if (!isHttpUrl(DONATE_URL)) return null;

  return (
    <p className="mt-8 px-4 text-center text-[11px] text-mute">
      <a href={DONATE_URL} target="_blank" rel="noopener noreferrer"
        onClick={(e) => { if (!isMobileDevice()) { e.preventDefault(); setQrOpen(true); } }}
        className="inline-flex items-center gap-1 underline-offset-2 hover:text-brand hover:underline">
        <Coffee size={11} aria-hidden />운영비 후원하기 · {DONATE_MIN_WON.toLocaleString("ko-KR")}원부터 (카카오페이)
      </a>

      {qrOpen && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setQrOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="donate-qr-title"
            className="relative w-full max-w-[260px] rounded-2xl border border-line bg-card p-5 text-center shadow-2xl">
            <button onClick={() => setQrOpen(false)} aria-label="닫기" autoFocus
              className="absolute right-2 top-2 rounded-full p-1.5 text-mute hover:text-ink"><X size={16} aria-hidden /></button>
            <h2 id="donate-qr-title" className="text-sm font-bold">휴대폰으로 찍어 주세요</h2>
            <p className="mt-1 text-xs text-mute">카카오페이 송금은 휴대폰에서만 열려요.<br />카메라로 QR을 찍으면 송금 화면이 떠요.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DONATE_QR_SRC} alt="카카오페이 후원 QR 코드" width={160} height={160}
              className="mx-auto mt-3 rounded-lg bg-white p-1" style={{ imageRendering: "pixelated" }} />
            <p className="mt-2 text-[11px] text-mute">{DONATE_MIN_WON.toLocaleString("ko-KR")}원부터, 금액은 송금 화면에서 정해요.</p>
          </div>
        </div>,
        document.body,
      )}
    </p>
  );
}
