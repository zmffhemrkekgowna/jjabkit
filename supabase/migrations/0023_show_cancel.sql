-- 0023: 공연 취소 관리 (shows 표에 칸 2개)
--   * 공연 취소는 삭제와 완전히 별개인 상태값이에요. 취소해도 공연·배역·배우·회차·캐스팅은 하나도 지우거나 바꾸지 않아요.
--   * cancelled_from: 비어 있으면(null) 정상 공연, 날짜가 있으면 취소된 공연이에요. 이 날짜(포함)부터의 회차가 '취소'로 보여요.
--     그 전에 이미 올라간 회차는 그대로 정상 회차예요(공연 도중에 남은 공연만 취소되는 경우).
--   * cancel_note: 취소 사유·공지(선택, 500자까지). 사용자 화면의 공연 상세에 보여요.
--   * 기존 공연은 모두 null(정상)로 시작해요. 기존 데이터는 바뀌지 않아요.
--   * 권한은 shows 표의 기존 규칙 그대로예요(누구나 읽기, 관리자만 쓰기). 새 규칙·함수·트리거는 없어요.
--   * 0001~0022를 먼저 실행한 뒤 실행하세요. 여러 번 실행해도 안전해요.
--
-- 되돌리기(필요하면):
--   alter table public.shows drop column if exists cancel_note, drop column if exists cancelled_from;

alter table public.shows add column if not exists cancelled_from date;
alter table public.shows add column if not exists cancel_note text;

alter table public.shows drop constraint if exists shows_cancel_note_check;
alter table public.shows add constraint shows_cancel_note_check check (cancel_note is null or char_length(cancel_note) <= 500);
