"use client";
import { useRef } from "react";

/**
 * 가로로 밀기(스와이프) 감지. 손가락을 왼쪽으로 밀면 onNext, 오른쪽으로 밀면 onPrev를 불러요.
 * - 가로로 48px 넘게, 세로보다 확실히 더 많이(1.5배) 움직였을 때만 인정해서 위아래 스크롤·탭과 헷갈리지 않아요.
 * - 터치(손가락)만 써요. 마우스 끌기는 달력 글자 선택과 겹쳐서 쓰지 않아요.
 */
export function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) { start.current = null; return; }
      const p = e.touches[0];
      start.current = { x: p.clientX, y: p.clientY, t: Date.now() };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current; start.current = null;
      if (!s) return;
      const p = e.changedTouches[0];
      const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (Date.now() - s.t > 1000 || Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) onNext(); else onPrev();
    },
    onTouchCancel: () => { start.current = null; },
  };
}
