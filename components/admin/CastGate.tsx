"use client";

import type { ReactNode } from "react";
import { LoadingInline } from "@/components/ui/Loading";
import { useAdminCast } from "./reload";

/** 회차별 캐스팅을 받는 중이면 작은 로딩(실패하면 다시 시도 버튼)을, 다 받았으면 children을 보여 줘요. */
export function CastWait() {
  const { error, retry } = useAdminCast();
  if (error) return (
    <div className="space-y-2 py-4 text-sm" data-testid="cast-error">
      <p className="text-mute">회차별 캐스팅을 불러오지 못했어요. ({error.slice(0, 120)})</p>
      <button onClick={retry} className="inline-flex min-h-[44px] items-center rounded-lg border border-brand px-4 text-sm font-bold text-brand">다시 시도</button>
    </div>
  );
  return <div className="py-4" data-testid="cast-wait"><LoadingInline label="회차별 캐스팅을 불러오는 중..." /></div>;
}

export default function CastGate({ children }: { children: ReactNode }) {
  const { ready } = useAdminCast();
  return ready ? <>{children}</> : <CastWait />;
}
