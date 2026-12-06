import Pusher from "pusher";

let cachedPusher: Pusher | null = null;

/**
 * Pusher 서버 클라이언트를 지연 생성합니다.
 *
 * 운영 환경(NODE_ENV=production)에서 필수 환경변수가 없으면 조용히 mock 설정으로
 * 동작하지 않고 즉시 예외를 던집니다. (설정 누락이 채널 서명 무력화로 이어지는 것을 방지)
 * 개발 환경에서는 기존처럼 mock 설정으로 동작합니다.
 */
export function getPusherServer(): Pusher {
  if (cachedPusher) return cachedPusher;

  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

  const missing = [
    !appId && "PUSHER_APP_ID",
    !key && "NEXT_PUBLIC_PUSHER_KEY",
    !secret && "PUSHER_SECRET",
    !cluster && "NEXT_PUBLIC_PUSHER_CLUSTER",
  ].filter(Boolean);

  if (missing.length > 0) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Pusher 환경변수가 설정되지 않았습니다: ${missing.join(", ")}`);
    }
    console.warn(`[pusher] 개발 환경: Pusher 환경변수 누락(${missing.join(", ")}) — mock 설정으로 동작합니다.`);
  }

  cachedPusher = new Pusher({
    appId: appId || "12345",
    key: key || "mock-key",
    secret: secret || "mock-secret",
    cluster: cluster || "ap3",
    useTLS: true,
  });

  return cachedPusher;
}
