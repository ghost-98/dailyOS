/* dailyOS 서비스 워커: 오프라인에서도 앱 화면이 열리게 한다.
 * - 화면(HTML): 네트워크 우선, 실패하면 마지막으로 본 화면
 * - 빌드 정적 파일(/_next/static, 아이콘): 캐시 우선(파일명에 해시가 있어 안전)
 * - 데이터(Supabase·API)는 캐시하지 않는다. 오프라인 입력은 앱의 대기열이 맡는다.
 */
const VERSION = "dailyos-v1";
const SHELL = ["/m/day", "/m/plan", "/m/insights", "/m/other", "/m/record", "/icon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL).catch(() => undefined)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) caches.open(VERSION).then((cache) => cache.put(request, response.clone()));
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match(url.pathname.startsWith("/m/") ? url.pathname : "/m/day")).then((hit) => hit || caches.match("/m/day"))),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => {
        if (response.ok) caches.open(VERSION).then((cache) => cache.put(request, response.clone()));
        return response;
      })),
    );
  }
});
