import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const done = (status: number) => new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 공연 목록(회차·배우)을 쓰는 사용자 화면. 공연 하나가 바뀌어도 이 화면들은 다시 만들어야 해요. */
const LIST_PAGES = ["/", "/today", "/my", "/backup"];
const MAX_SHOWS = 30; // 이보다 많으면 그냥 전체를 새로 만들어요

/**
 * 관리자가 저장한 뒤 부르는 주소예요. 캐시해 둔 사용자 화면을 새로 만들게 해요(즉시 반영).
 * 본문 { shows: [공연 id…] } → 그 공연 상세 + 공연 목록 화면만({ shows: [] }면 공연 목록 화면만).
 * { all: true }·본문 없음·shows가 배열이 아님·30개 초과 → 사용자 화면 전체(예전과 같음).
 * 관리자(DB의 is_admin())만 실행할 수 있어요. 그 밖의 요청은 아무것도 하지 않아요.
 */
export async function POST(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done(403);
  try {
    const db = await createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) return done(401);
    const { data: isAdmin } = await db.rpc("is_admin");
    if (isAdmin !== true) return done(403);
    const body = (await req.json().catch(() => null)) as { all?: unknown; shows?: unknown } | null;
    const listed = Array.isArray(body?.shows);
    const ids = listed ? [...new Set((body!.shows as unknown[]).filter((x): x is string => typeof x === "string" && UUID.test(x)))] : [];
    if (body?.all === true || !listed || ids.length > MAX_SHOWS) {
      revalidatePath("/", "layout"); // 첫 화면·오늘공연·공연 상세 전부·마이페이지·안내 등 사용자 화면 전체
    } else {
      LIST_PAGES.forEach((p) => revalidatePath(p));
      ids.forEach((id) => revalidatePath(`/shows/${id}`));
    }
    return done(204);
  } catch (e) {
    console.error("[revalidate] 실패:", e instanceof Error ? e.message.slice(0, 120) : "unknown");
    return done(500);
  }
}

export const GET = () => done(405);
