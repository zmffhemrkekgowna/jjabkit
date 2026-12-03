import { LoadingScreen } from "@/components/ui/Loading";

/**
 * 페이지를 처음 열거나 다른 페이지로 이동할 때 데이터가 올 때까지 보여주는 로딩 화면이에요. 데이터가 오면 자동으로 사라져요.
 * 각 주소의 loading.tsx가 이걸 그대로 내보내요.
 *
 * ※ 홈(/)과 공연 상세(/shows/[id])에는 일부러 loading.tsx를 두지 않아요.
 *   loading.tsx가 있으면 Next.js가 본문을 Suspense로 감싸는데, React는 감싼 본문이 12.8KB보다 크면
 *   (캐시해 둔 페이지라도) 처음 HTML에 로딩 화면을 먼저 보이게 넣고 본문은 숨김 영역에 넣어요.
 *   그러면 자바스크립트를 안 돌리는 검색 로봇에는 로딩 화면만 보여요(애드센스 심사 대비, 2026-12-03 확인).
 *   두 화면은 캐시돼 있어서 이동할 때 보통 바로 열리고, 늦어지면 이전 화면이 잠시 그대로 보여요.
 */
export default function RouteLoading() {
  return (
    <main aria-busy="true" className="mx-auto max-w-3xl px-4">
      <LoadingScreen slowHint />
    </main>
  );
}
