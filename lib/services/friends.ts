import { RequestStatus } from "../../generated/prisma/enums";
import { prisma } from "../db/prisma";

export async function getFriends(userId: number) {
  const relations = await prisma.friendship.findMany({
    where: { userId },
    include: {
      friend: {
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          avatarId: true,
          avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } },
        },
      },
    },
    orderBy: { friend: { name: "asc" } },
  });
  return relations.map((relation) => relation.friend);
}

export async function getFriendRequestById(id: number) {
  return prisma.friendRequest.findUnique({
    where: { id },
    select: { senderId: true, receiverId: true },
  });
}

export async function getFriendRequests(userId: number) {
  return prisma.friendRequest.findMany({
    where: {
      status: RequestStatus.PENDING,
      OR: [{ receiverId: userId }, { senderId: userId }],
    },
    include: {
      sender: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
      receiver: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function sendFriendRequest(senderId: number, receiverId: number) {
  if (senderId === receiverId) throw new Error("Нельзя добавить самого себя");

  const [receiver, existingFriendship, reverseFriendship] = await Promise.all([
    prisma.user.findUnique({ where: { id: receiverId }, select: { id: true, isBanned: true } }),
    prisma.friendship.findUnique({ where: { userId_friendId: { userId: senderId, friendId: receiverId } } }),
    prisma.friendship.findUnique({ where: { userId_friendId: { userId: receiverId, friendId: senderId } } }),
  ]);
  if (!receiver || receiver.isBanned) throw new Error("Пользователь не найден");
  if (existingFriendship || reverseFriendship) throw new Error("Пользователь уже в друзьях");

  const reverseRequest = await prisma.friendRequest.findUnique({
    where: { senderId_receiverId: { senderId: receiverId, receiverId: senderId } },
  });

  if (reverseRequest?.status === RequestStatus.PENDING) {
    await acceptFriendRequest(reverseRequest.id, senderId);
    return prisma.friendRequest.findUniqueOrThrow({
      where: { id: reverseRequest.id },
      include: {
        sender: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
        receiver: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
      },
    });
  }

  return prisma.friendRequest.upsert({
    where: { senderId_receiverId: { senderId, receiverId } },
    create: { senderId, receiverId },
    update: { status: RequestStatus.PENDING },
    include: {
      sender: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
      receiver: { select: { id: true, name: true, email: true, status: true, avatarId: true, avatar: { select: { id: true, fileName: true, fileSize: true, mimeType: true, uploadedAt: true } } } },
    },
  });
}

export async function acceptFriendRequest(requestId: number, userId: number) {
  const request = await prisma.friendRequest.findUnique({ where: { id: requestId } });
  if (!request || request.receiverId !== userId) throw new Error("Заявка не найдена");
  if (request.status !== RequestStatus.PENDING) throw new Error("Заявка уже обработана");

  await prisma.$transaction([
    prisma.friendRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.ACCEPTED },
    }),
    prisma.friendship.createMany({
      data: [
        { userId: request.senderId, friendId: request.receiverId },
        { userId: request.receiverId, friendId: request.senderId },
      ],
      skipDuplicates: true,
    }),
  ]);
  return { success: true };
}

export async function declineFriendRequest(requestId: number, userId: number) {
  const request = await prisma.friendRequest.findUnique({ where: { id: requestId } });
  if (!request || request.receiverId !== userId || request.status !== RequestStatus.PENDING) throw new Error("Заявка не найдена или уже обработана");
  return prisma.friendRequest.update({
    where: { id: requestId },
    data: { status: RequestStatus.DECLINED },
  });
}

export async function removeFriend(userId: number, friendId: number) {
  await prisma.friendship.deleteMany({
    where: {
      OR: [
        { userId, friendId },
        { userId: friendId, friendId: userId },
      ],
    },
  });
  return { success: true };
}
