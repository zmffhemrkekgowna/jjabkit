import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { fetchSitePagesSafe } from "@/lib/db/pages";
import { createPublicClient } from "@/lib/supabase/public";

export const revalidate = 86400; // 캐시해 두고, 관리자가 추가·수정·삭제하면 바로 새로 만들어요(/api/revalidate)
export const metadata: Metadata = { title: "이용 안내 - JJabKit", description: "JJabKit(짭킷) 이용 안내와 소개, 개인정보처리방침, 문의", alternates: { canonical: "/guide" } };

/** 본문에서 목록에 보여줄 한 줄 미리보기. 소제목·목록 기호는 빼요. */
function previewOf(body: string): string {
  const line = body.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("## "));
  return (line ?? "").replace(/^[-*] /, "").slice(0, 80);
}

/** 사용자 화면의 '이용 안내' 목록. 관리자 화면의 안내 페이지와 같은 데이터(site_pages)를 읽어요. 읽기만 가능해요. */
export default async function GuidePage() {
  const db = createPublicClient();
  const { builtin, custom } = await fetchSitePagesSafe(db);
  const page = (s: "about" | "privacy" | "contact") => ({ href: `/${s}`, title: builtin[s].title, body: builtin[s].body });
  const asItem = (p: { slug: string; title: string; body: string }) => ({ href: `/guide/${p.slug}`, title: p.title, body: p.body });
  // 팝업 광고 문의(주소 popup-ads)는 관리자 화면에서 만든·고친 일반 안내 페이지예요. 목록 순서는 소개 → 개인정보처리방침 → 팝업 광고 문의 → 문의, 그 아래에 새로 추가한 안내가 추가한 순서대로 붙어요.
  const ad = custom.filter((p) => p.slug === "popup-ads").map(asItem);
  const items = [
    page("about"), page("privacy"), ...ad, page("contact"),
    ...custom.filter((p) => p.slug !== "popup-ads").map(asItem), // 관리자가 새로 추가한 안내는 아래로, 추가한 순서대로
  ];
  return (
    <div className="mx-auto max-w-2xl px-4 pb-10 pt-5">
      <h1 className="font-serif text-2xl font-bold">이용 안내</h1>
      <p className="mt-1 text-sm text-mute">서비스 이용에 도움이 되는 안내를 모아 두었어요.</p>
      <ul aria-label="안내 페이지 목록" className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} className="flex items-center gap-3 px-4 py-3 hover:bg-hit">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{it.title}</span>
                {previewOf(it.body) && <span className="mt-0.5 block truncate text-xs text-mute">{previewOf(it.body)}</span>}
              </span>
              <ChevronRight size={16} aria-hidden className="shrink-0 text-mute" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
