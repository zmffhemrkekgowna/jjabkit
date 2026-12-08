/**
 * 운영비 후원 설정. 마이페이지 하단 '운영비 후원' 카드에서 써요.
 * - DONATE_URL: 카카오페이 송금코드 링크(카카오톡 > 더보기 > 스캐너 아이콘 > 송금코드 > 링크 복사).
 *   비워 두면 카드가 보이지 않아요.
 * - 금액은 후원하는 사람이 카카오페이 화면에서 직접 정해요. 링크로 최소 금액을 강제할 수는 없어서 안내 문구로만 알려요.
 */
export const DONATE_URL = "https://qr.kakaopay.com/FWpJHOf2v";
export const DONATE_MIN_WON = 100;
/** 컴퓨터에서 링크를 누르면 보여줄 QR 이미지(public/donate-qr.svg, DONATE_URL로 만든 것). 링크를 바꾸면 QR도 다시 만들어야 해요. */
export const DONATE_QR_SRC = "/donate-qr.svg";
