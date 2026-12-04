/** 이벤트 막대 색 고르기 도우미. 색은 '#rrggbb' 형식만 써요. */
export const isHex6 = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);

/** 바탕색 위에서 글자가 잘 읽히도록 흰색/검정을 골라요(WCAG 상대 휘도 기준). */
export function readableOn(hex: string): string {
  if (!isHex6(hex)) return "#ffffff";
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return L > 0.4 ? "#111111" : "#ffffff";
}

/** 막대 색 추천 8가지. */
export const EVENT_COLORS: { name: string; hex: string }[] = [
  { name: "빨강", hex: "#dc2626" }, { name: "주황", hex: "#ea580c" }, { name: "노랑", hex: "#facc15" }, { name: "초록", hex: "#16a34a" },
  { name: "파랑", hex: "#2563eb" }, { name: "보라", hex: "#7c3aed" }, { name: "분홍", hex: "#db2777" }, { name: "회색", hex: "#6b7280" },
  { name: "검정", hex: "#1b1a22" },
];

/** 글자색을 흰색/검정 중 대비가 더 큰 쪽으로 골라요(WCAG 대비비 기준이라 어떤 바탕색에서도 최소 약 4.6:1). 이벤트 막대의 readableOn과 달리 공연 카드에만 써요. */
export function readableText(hex: string): string {
  if (!isHex6(hex)) return "#ffffff";
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

/**
 * 공연 스케줄 색 팔레트 11가지. 버건디 디자인과 어울리는 차분한 색이고 형광색은 넣지 않았어요.
 * 새 공연에는 이 중 가장 적게 쓰인 색이 자동으로 배정돼요(supabase/migrations/0015의 pick_show_color와 같은 순서·같은 값이에요).
 */
export const SHOW_COLORS: { name: string; hex: string }[] = [
  { name: "로즈", hex: "#b4505f" }, { name: "스틸 블루", hex: "#4f78a8" }, { name: "세이지 그린", hex: "#4c8a6c" },
  { name: "오커", hex: "#b98433" }, { name: "바이올렛", hex: "#7658a6" }, { name: "틸", hex: "#3a8c96" },
  { name: "테라코타", hex: "#b8552f" }, { name: "올리브", hex: "#7b8a3a" }, { name: "플럼", hex: "#9c5589" },
  { name: "코코아", hex: "#8a6a4f" }, { name: "슬레이트", hex: "#6b7d8c" },
];

/* ───────── 공연 스케줄 색 → 파스텔 카드 색 (화면에 그릴 때만 바꿔요. DB에 저장된 색은 그대로예요) ───────── */

type Rgb = [number, number, number];
const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
const hexOf = (c: Rgb) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, "0")).join("");
const lumOf = (c: Rgb) => { const [r, g, b] = c.map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: Rgb, b: Rgb) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
/** CIELAB 밝기(L*, 0~100). 사람 눈에 보이는 밝기라서 색상마다 밝기를 고르게 맞출 때 써요. */
const lightOf = (c: Rgb) => 116 * labF(lumOf(c)) - 16;
/** CIELAB 채도(C*). 눈에 보이는 '진하기'라서 초록·노랑처럼 밝아도 쨍해 보이는 색을 눌러 줄 때 써요. */
const chromaOf = (c: Rgb) => {
  const [r, g, b] = c.map(toLin);
  const fx = labF((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), fy = labF(0.2126 * r + 0.7152 * g + 0.0722 * b), fz = labF((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return Math.hypot(500 * (fx - fy), 200 * (fy - fz));
};
function toHsl([r, g, b]: Rgb): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function fromHsl(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * 보정 기준(실제 색으로 비교해서 정한 값이에요)
 *  - 색조(H): 원래 색 그대로.
 *  - 채도(S): 0.1 + 원래 채도 × 1.2, 최대 0.75 (원래 채도가 높을수록 조금 더 진한 파스텔 → 공연끼리 구분이 남아요). 거의 회색(0.05 미만)이면 회색 그대로.
 *  - 밝기: 눈에 보이는 밝기(L*)를 82~92 사이로 맞춰요. 원래 밝은 색은 조금 더 밝게, 어두운 색은 조금 덜 밝게(86 + (원래 L* − 50) × 0.5).
 *  - 진하기 상한: 눈에 보이는 채도(C*)가 32를 넘으면 채도를 조금씩 낮춰요(초록·노랑이 형광처럼 보이지 않게).
 *  - 글자색: 같은 색조의 아주 진한 색. 바탕과 대비 7:1 이상이 될 때까지 더 어둡게 해요.
 */
export const PASTEL = { satBase: 0.1, satGain: 1.2, satMax: 0.75, lightBase: 86, lightGain: 0.5, lightMin: 82, lightMax: 92, maxChroma: 32, textContrast: 7 } as const;

const pastelCache = new Map<string, { bg: string; fg: string }>();
/** 공연 스케줄 색(#rrggbb)을 달력 카드용 파스텔 바탕색(bg)과 진한 글자색(fg)으로 바꿔요. 형식이 틀리면 null. */
export function schedulePastel(hex: string): { bg: string; fg: string } | null {
  if (!isHex6(hex)) return null;
  const key = hex.toLowerCase();
  const hit = pastelCache.get(key);
  if (hit) return hit;
  const src = rgbOf(key);
  const [h, s] = toHsl(src);
  const P = PASTEL;
  let s2 = s < 0.05 ? 0 : clamp(P.satBase + P.satGain * s, 0, P.satMax);
  const target = clamp(P.lightBase + (lightOf(src) - 50) * P.lightGain, P.lightMin, P.lightMax);
  let bg: Rgb = src;
  for (let k = 0; k < 40; k++) {
    let lo = 0.4, hi = 0.98; // HSL 명도를 바꿔 가며 목표 밝기(L*)를 찾아요
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (lightOf(fromHsl(h, s2, m)) < target) lo = m; else hi = m; }
    bg = fromHsl(h, s2, (lo + hi) / 2);
    if (chromaOf(bg) <= P.maxChroma) break;
    s2 *= 0.95;
  }
  const fs = clamp(s * 0.8, 0, 0.6);
  let fl = 0.28, fg = fromHsl(h, fs, fl);
  while (ratio(fg, bg) < P.textContrast && fl > 0.02) { fl -= 0.01; fg = fromHsl(h, fs, fl); }
  const out = { bg: hexOf(bg), fg: hexOf(fg) };
  pastelCache.set(key, out);
  return out;
}

/**
 * 공연 스케줄 색으로 칠하는 카드에 붙일 class와 style. 라이트 모드는 파스텔(schedulePastel),
 * 다크 모드는 예전처럼 저장된 색 그대로 + 흰/검정 글자(globals.css의 .jjk-sched).
 */
export function schedCard(hex: string): { className: string; style: Record<string, string> } | null {
  const p = schedulePastel(hex);
  if (!p) return null;
  return { className: "jjk-sched", style: { "--sc-bg": p.bg, "--sc-fg": p.fg, "--sc-bg-d": hex, "--sc-fg-d": readableText(hex) } };
}
