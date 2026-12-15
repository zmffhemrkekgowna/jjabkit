import type { Metadata } from "next";
import ShowList from "@/components/ShowList";
import { fetchShowsLite } from "@/lib/db/shows";
import { readPublic } from "@/lib/supabase/public";
import { showsForList } from "@/lib/listData";

// 캐시해 두고 재사용해요. 관리자가 저장하면 바로 새로 만들어요(/api/revalidate). lib/cachePolicy.ts 참고
export const revalidate = 86400;
// 검색엔진에 알려 줄 표준 주소(중복 주소가 있어도 이 주소로 모아요)
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function HomePage() {
  // 홈에서 쓰지 않는 회차별 캐스트는 빼고 보내요(페이지 크기·휴대폰 첫 화면 속도). lib/listData.ts 참고
  return <ShowList shows={showsForList(await readPublic(fetchShowsLite, []))} />;
}
