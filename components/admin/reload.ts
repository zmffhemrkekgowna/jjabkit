"use client";

import { createContext, useContext } from "react";

/** 관리자 데이터 다시 불러오기(AdminData가 제공, 저장 성공 후 useAdminRun이 불러요). 제공자 밖이면 null. */
export const AdminReloadContext = createContext<(() => Promise<void>) | null>(null);
export const useAdminReload = () => useContext(AdminReloadContext);

/**
 * 회차별 캐스팅을 다 받았는지(2026-12-11).
 * 관리자 화면은 처음에 캐스팅 없는 가벼운 데이터로 먼저 뜨고, 캐스팅 전체는 뒤에서 따로 받아요.
 * 캐스팅이 필요한 곳(공연 편집·엑셀 미리보기의 기존 캐스팅 비교·캐스팅 변경·배우 이름 변경·백업)은 ready가 될 때까지 기다려요.
 * 제공자 밖(시험용 화면 등)에서는 이미 다 받은 것으로 봐요.
 */
export interface AdminCastState { ready: boolean; error: string; retry: () => void }
export const AdminCastContext = createContext<AdminCastState>({ ready: true, error: "", retry: () => {} });
export const useAdminCast = () => useContext(AdminCastContext);
