import type { ReactNode } from "react";

export const metadata = { title: "공연 관리 · JJabKit", robots: { index: false, follow: false } }; // 검색에 나오지 않게

/**
 * 관리자 화면 잠금(2026-12-11 정리):
 * - 문 잠금: middleware.ts가 /admin 요청마다 로그인·관리자(is_admin)를 확인해요. 아니면 로그인 화면이나 첫 화면으로 보내요.
 * - 진짜 금고: DB의 RLS·함수. 공연·회차 등 쓰기, 방문자 통계·업로드 이력 읽기는 모두 is_admin()일 때만 돼요.
 * 예전엔 이 layout이 미들웨어와 같은 확인을 한 번 더 했는데(Supabase 왕복 2번 + 매번 서버에서 페이지 만들기),
 * 화면에 데이터가 들어 있지 않은 껍데기라 빼고, 페이지를 미리 만들어 두게 했어요(데이터는 브라우저가 AdminData에서 받아요).
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
