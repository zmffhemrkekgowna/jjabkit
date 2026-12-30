/** 프로토타입 화면이 쓰는 모양 그대로. DB 행은 lib/db/shows.ts에서 이 모양으로 바꿔요. */
export type Genre = "뮤지컬" | "연극" | "콘서트";
/** 공연 상태는 저장하지 않고 개막일·종료일로 계산해요(lib/status.ts). */
export type { ShowStatus as Status } from "@/lib/status";

export interface CastMember { id: string; n: string }
export interface Role { id: string; name: string; short: string; actors: CastMember[] }

export interface Session {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  /** roleId -> castMemberId ('' 이면 미정) */
  cast: Record<string, string>;
  curtain: boolean;
  /** DB 열(is_time_sale)·백업 호환용. 화면에서는 쓰지 않고, 저장할 때 기존 값만 그대로 전달해요. */
  timesale: boolean;
  /**
   * 캐스팅 변경(DB 0021)이 덧씌워진 배역: roleId -> 변경 전 배우 이름. 사용자 화면에서만 붙어요(lib/db/castChanges.ts).
   * 이때 cast[roleId]는 이미 바뀐 배우 id예요. 관리자 화면·저장에는 절대 쓰지 않아요.
   */
  changes?: Record<string, string>;
  /** 취소된 공연의 취소 적용일(포함) 이후 회차면 true. DB에 회차별로 저장하지 않고 공연의 cancelFrom으로 계산해요(lib/db/shows.ts). */
  cancelled?: boolean;
}

export interface Show {
  id: string;
  title: string;
  genre: Genre;
  start: string;
  end: string;
  venue: string;
  region: string;
  age: string;
  run: string;
  eb: string;
  grad: string;
  /** 달력·일정 카드에 쓰는 공연별 스케줄 색(#rrggbb). 비어 있으면 포스터 색을 대신 써요. 회차마다 따로 저장하지 않아요. */
  color: string;
  img: string;
  /** 처음 등록한 시각(ISO). 사용자 목록 NEW 배지·관리자 '등록' 날짜에 써요. 백업 등에서 없으면 비어 있어요. */
  created?: string;
  /** 회차·캐스팅을 마지막으로 바꾼 시각(ISO, DB 0020이 자동 기록). UPDATE 배지·관리자 '일정 수정' 날짜에 써요. 기록 전이면 비어 있어요. */
  schedUpdated?: string;
  /** 공연 취소(DB 0023). 비어 있으면 정상, 날짜(YYYY-MM-DD)가 있으면 취소된 공연 — 이 날짜부터의 회차가 취소예요. 삭제·날짜로 계산하는 상태와는 별개예요. */
  cancelFrom?: string;
  /** 취소 사유·공지(선택) */
  cancelNote?: string;
  /** 기본 포스터에 얹는 글자 (공연명을 공백으로 나눔) */
  poster: string[];
  roles: Role[];
  sessions: Session[];
}

export type ShowPatch = Partial<
  Pick<Show, "title" | "genre" | "start" | "end" | "venue" | "region" | "age" | "run" | "eb" | "grad" | "img" | "color">
>;

export interface SessionInput {
  date: string;
  time: string;
  cast: Record<string, string>;
  curtain: boolean;
  /** DB 열(is_time_sale)·백업 호환용. 화면에서는 쓰지 않고, 저장할 때 기존 값만 그대로 전달해요. */
  timesale: boolean;
}
