import { NextResponse } from "next/server";
import { getPusherServer } from "@/lib/pusher";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const CHAT_CHANNEL_PREFIX = "private-chat-";
const ADMIN_CHANNEL = "private-admin";

/**
 * 요청된 채널이 이 사용자에게 허용된 채널인지 검증합니다.
 * - private-chat-<idA>-<idB>: 두 참여자 ID 중 하나가 로그인 사용자여야 함
 * - private-admin: 서버 DB 기준 OWNER/ADMIN 역할만 허용 (세션 토큰의 role은 로그인 시점 값이라 신뢰하지 않음)
 */
async function isChannelAllowed(channel: string, userId: string): Promise<boolean> {
  if (channel === ADMIN_CHANNEL) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return user?.role === "OWNER" || user?.role === "ADMIN";
  }

  if (channel.startsWith(CHAT_CHANNEL_PREFIX)) {
    const participantIds = channel.slice(CHAT_CHANNEL_PREFIX.length).split("-");
    if (participantIds.length !== 2) return false;
    if (participantIds.some((id) => id.length === 0)) return false;
    return participantIds.includes(userId);
  }

  return false;
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return new NextResponse("Unauthorized (로그인 만료)", { status: 401 });
  }

  // Pusher-js 클라이언트가 보내는 인증 폼 데이터
  const data = await req.formData();
  const socketId = data.get("socket_id");
  const channel = data.get("channel_name");

  if (typeof socketId !== "string" || typeof channel !== "string" || !socketId || !channel) {
    return NextResponse.json({ error: "Bad Request" }, { status: 400 });
  }

  // 인가된 채널만 서버 서명을 발급한다.
  if (!(await isChannelAllowed(channel, session.user.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const authResponse = getPusherServer().authorizeChannel(socketId, channel, {
      user_id: session.user.id,
      user_info: {
        name: session.user.name,
      }
    });
    return NextResponse.json(authResponse);
  } catch(err) {
    console.error("Pusher Auth Error", err);
    return new NextResponse("Pusher 서버 인증 오류 발생", { status: 500 });
  }
}
