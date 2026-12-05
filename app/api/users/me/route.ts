import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { getUserById, updateUserProfile } from "@/lib/services/user";
import { writeAuditLog } from "@/lib/services/audit";
import { notifySocketUserProfileUpdated } from "@/lib/server/socket-admin";

export async function PATCH(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : undefined;
  if (name !== undefined && (!name || name.length > 50)) {
    return NextResponse.json({ error: "Имя должно содержать от 1 до 50 символов" }, { status: 400 });
  }
  const avatarAttachmentId = Object.prototype.hasOwnProperty.call(body, "avatarAttachmentId")
    ? body.avatarAttachmentId === null ? null : Number(body.avatarAttachmentId)
    : undefined;
  if (avatarAttachmentId !== undefined && avatarAttachmentId !== null && (!Number.isSafeInteger(avatarAttachmentId) || avatarAttachmentId <= 0)) {
    return NextResponse.json({ error: "Некорректный идентификатор аватара" }, { status: 400 });
  }

  const previous = await getUserById(userId);
  try {
    const user = await updateUserProfile(userId, { name, avatarAttachmentId });
    const changes = {
      ...(name !== undefined && previous?.name !== name ? { name: { old: previous?.name ?? null, new: name } } : {}),
      ...(avatarAttachmentId !== undefined && previous?.avatarId !== avatarAttachmentId ? {
        avatar: {
          old: previous?.avatar ? { id: previous.avatar.id, fileName: previous.avatar.fileName, fileSize: previous.avatar.fileSize, mimeType: previous.avatar.mimeType } : null,
          new: user.avatar ? { id: user.avatar.id, fileName: user.avatar.fileName, fileSize: user.avatar.fileSize, mimeType: user.avatar.mimeType } : null,
        },
      } : {}),
    };
    await Promise.allSettled([
      writeAuditLog({ actorId: userId, source: "USER", action: "user.profile_updated", entity: "User", entityId: userId, metadata: { changes } }),
      notifySocketUserProfileUpdated(user),
    ]);
    return NextResponse.json({ user });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось обновить профиль" }, { status: 400 });
  }
}
