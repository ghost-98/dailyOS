"use client";

import { useEffect } from "react";

/** 배포 빌드에서만 서비스 워커를 등록한다(개발 중 캐시가 화면 갱신을 막지 않도록). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("Service worker registration failed", error));
  }, []);
  return null;
}
