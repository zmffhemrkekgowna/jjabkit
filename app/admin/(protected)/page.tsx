import AdminData from "@/components/admin/AdminData";

/**
 * 관리자 화면. 미리 만들어 둔 껍데기 페이지예요(데이터 없음).
 * 잠금은 middleware.ts(요청마다 관리자 확인) + DB RLS가 맡고, 데이터는 브라우저가 직접 불러와요(AdminData).
 * 처음 열 탭(?tab=)은 서버가 아니라 브라우저가 주소에서 읽어요 — 그래야 페이지를 미리 만들 수 있어요.
 */
export default function AdminPage() {
  return <AdminData />;
}
