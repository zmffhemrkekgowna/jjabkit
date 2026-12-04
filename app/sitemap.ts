import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/site";
import { createPublicClient } from "@/lib/supabase/public";

// 하루에 한 번만 새로 만들어요(새 공연은 늦어도 하루 안에 지도에 들어가요). Vercel 사용량을 아끼려고 방문마다 만들지 않아요.
export const revalidate = 86400;

/** 공연 상세 주소 목록. 홈 첫 화면에는 '공연 중'만 링크돼 있어서, 개막 예정·종료 공연도 검색 로봇이 찾을 수 있게 모두 넣어요. id만 읽어요. */
async function showIds(): Promise<string[]> {
  const db = createPublicClient();
  if (!db) return [];
  try {
    const { data, error } = await db.from("shows").select("id").order("start_date", { ascending: true });
    if (error || !Array.isArray(data)) return [];
    return data.map((r: { id: unknown }) => r.id).filter((id): id is string => typeof id === "string");
  } catch {
    return []; // 실패해도 기본 페이지 목록은 내보내요
  }
}

/** /sitemap.xml — 검색에 나와야 할 공개 페이지 목록. 개인 화면(마이페이지·데이터 백업)과 관리자 화면은 넣지 않아요. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicOrigin();
  const pages = ["/", "/today", "/guide", "/about", "/privacy", "/contact"];
  const ids = await showIds();
  return [
    ...pages.map((p) => ({ url: `${base}${p === "/" ? "" : p}`, changeFrequency: "daily" as const, priority: p === "/" ? 1 : 0.5 })),
    ...ids.map((id) => ({ url: `${base}/shows/${id}`, changeFrequency: "daily" as const, priority: 0.8 })),
  ];
}
