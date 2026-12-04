import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/site";

/** /robots.txt — 검색 로봇에게 사이트 지도 위치를 알려 주고, 관리자·내부 주소는 빼 달라고 해요. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    sitemap: `${publicOrigin()}/sitemap.xml`,
  };
}
