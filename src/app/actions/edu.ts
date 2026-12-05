"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * 커리큘럼 노드 완료 처리
 *
 * 보상(EXP·완료 기록)은 클라이언트가 보낸 값을 쓰지 않고 서버 DB(Curriculum)에서 조회합니다.
 * 같은 노드는 UserLearning의 (userId, curriculumId) 유니크 제약으로 한 번만 인정됩니다.
 */
export async function completeCurriculumNode(curriculumId: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new Error("인증 실패");

  const userId = session.user.id;

  const node = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: { id: true, title: true, expReward: true },
  });
  if (!node) throw new Error("존재하지 않는 학습 노드입니다.");

  // 이미 완료한 노드라면 재지급하지 않는다.
  const existing = await prisma.userLearning.findUnique({
    where: { userId_curriculumId: { userId, curriculumId: node.id } },
    select: { id: true },
  });
  if (existing) {
    const current = await prisma.user.findUnique({
      where: { id: userId },
      select: { exp: true },
    });
    return { success: false, alreadyCompleted: true, newExp: current?.exp ?? 0 };
  }

  // 학습 완료 = 활동 시간 = 동아리 잔디. 보상 값은 서버가 결정한 node.expReward만 사용한다.
  const updatedUser = await prisma.$transaction(async (tx) => {
    await tx.userLearning.create({
      data: { userId, curriculumId: node.id },
    });

    const user = await tx.user.update({
      where: { id: userId },
      data: {
        exp: { increment: node.expReward },
        totalCommits: { increment: 1 },
      },
    });

    await tx.checkIn.create({
      data: {
        userId,
        duration: 30, // 가상의 코딩학습 30분 인정
        status: "COMPLETED",
        message: `성장 퀘스트 완료 🚀 [${node.title}] (EXP +${node.expReward})`,
      },
    });

    return user;
  });

  return { success: true, newExp: updatedUser.exp, expReward: node.expReward };
}
