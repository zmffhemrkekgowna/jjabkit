"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import type { Role } from "@/types/show";

/**
 * 한 배역에 배우 여러 명(DB 0024). 원래 배우 칸(children) 옆에 작은 '+'가 있고, 고르면 '함께 출연' 이름표로 붙어요. ×를 누르면 빠져요.
 * ids는 그 배역의 배우 전부(첫 배우 포함, 순서대로)예요. 첫 배우를 고르기 전이거나 더 고를 배우가 없으면 '+'를 보여주지 않아요.
 */
export default function ExtraCast({ role, ids, onChange, children }: { role: Role; ids: string[]; onChange: (ids: string[]) => void; children: ReactNode }) {
  const rest = role.actors.filter((a) => !ids.includes(a.id));
  const extra = ids.slice(1);
  return (
    <>
      <div className="sm:flex sm:items-center sm:gap-1">
        <div className="min-w-0 flex-1">{children}</div>
        {ids.length > 0 && rest.length > 0 && (
          <select value="" onChange={(e) => e.target.value && onChange([...ids, e.target.value])} aria-label={`${role.name} 함께 출연하는 배우 추가`} title="함께 출연하는 배우 추가"
            className="mt-1 min-h-[44px] w-full cursor-pointer appearance-none rounded-lg border border-dashed border-line bg-card px-3 text-center text-sm text-mute hover:border-brand hover:text-brand sm:mt-0 sm:min-h-[38px] sm:w-9 sm:shrink-0 sm:px-0">
            <option value="">+</option>
            {rest.map((a) => <option key={a.id} value={a.id}>{a.n}</option>)}
          </select>
        )}
      </div>
      {extra.length > 0 && (
        <ul aria-label={`${role.name} 함께 출연`} className="mt-1.5 flex flex-wrap gap-1.5">
          {extra.map((id) => {
            const n = role.actors.find((a) => a.id === id)?.n ?? "미정";
            return (
              <li key={id} className="inline-flex items-center rounded-full border border-line bg-hit pl-3 text-sm">
                {n}
                <button type="button" onClick={() => onChange(ids.filter((x) => x !== id))} aria-label={`${n} 빼기`} className="inline-flex h-11 w-10 items-center justify-center text-mute hover:text-brand sm:h-8 sm:w-8"><X size={14} aria-hidden /></button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
