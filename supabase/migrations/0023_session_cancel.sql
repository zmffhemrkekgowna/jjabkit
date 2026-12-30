-- 0023: 회차 취소 관리 (sessions 표에 칸 2개)
--   * 공연의 여러 회차 중 특정 회차만 취소로 표시해요. 회차 삭제와는 완전히 별개예요 — 회차·캐스팅은 그대로 남아요.
--   * is_cancelled: 취소된 회차면 true. 기존 회차는 모두 false(정상)로 시작해요.
--   * cancel_note: 취소 사유·공지(선택, 500자까지). 사용자 화면의 공연 상세·회차 상세에 보여요.
--   * 권한은 sessions 표의 기존 규칙 그대로예요(누구나 읽기, 관리자만 쓰기). 새 규칙·함수·트리거는 없어요.
--   * 회차 저장·일괄 수정·엑셀 붙여넣기 함수는 이 칸을 건드리지 않아서, 취소 상태가 풀리지 않아요.
--   * 0001~0022를 먼저 실행한 뒤 실행하세요. 여러 번 실행해도 안전해요.
--
-- 되돌리기(필요하면):
--   alter table public.sessions drop column if exists cancel_note, drop column if exists is_cancelled;

alter table public.sessions add column if not exists is_cancelled boolean not null default false;
alter table public.sessions add column if not exists cancel_note text;

alter table public.sessions drop constraint if exists sessions_cancel_note_check;
alter table public.sessions add constraint sessions_cancel_note_check check (cancel_note is null or char_length(cancel_note) <= 500);
