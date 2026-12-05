import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { isChatMember } from "@/lib/services/chat";
import { createAttachmentUpload } from "@/lib/services/attachments";
import { writeAuditLog } from "@/lib/services/audit";
import { prisma } from "@/lib/db/prisma";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });

  try {
    const body = await request.json() as { purpose?: unknown; chatId?: unknown; fileName?: unknown; fileSize?: unknown; mimeType?: unknown };
    if (body.purpose !== undefined && !["message", "user_avatar", "chat_avatar"].includes(String(body.purpose))) {
      return NextResponse.json({ error: "Неизвестный тип загрузки" }, { status: 400 });
    }
    const purpose = body.purpose === "user_avatar" || body.purpose === "chat_avatar" ? body.purpose : "message";
    const mimeType = String(body.mimeType ?? "").split(";")[0].trim().toLowerCase();
    const fileSize = Number(body.fileSize);

    const allowedAvatarMimeTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"]);
    if (purpose !== "message" && !allowedAvatarMimeTypes.has(mimeType)) {
      return NextResponse.json({ error: "Аватар должен быть изображением PNG, JPEG, WebP, GIF или AVIF" }, { status: 400 });
    }
    if (purpose !== "message" && (!Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > 10 * 1024 * 1024)) {
      return NextResponse.json({ error: "Размер аватара не должен превышать 10 МБ" }, { status: 400 });
    }

    const chatId = Number(body.chatId);
    if (purpose === "message") {
      if (!Number.isSafeInteger(chatId) || chatId <= 0) {
        return NextResponse.json({ error: "Не указан чат" }, { status: 400 });
      }
      if (!await isChatMember(chatId, userId)) {
        return NextResponse.json({ error: "Нет доступа к чату" }, { status: 403 });
      }
    }

    if (purpose === "chat_avatar") {
      const chat = await prisma.chat.findUnique({ where: { id: chatId }, select: { creatorId: true, kind: true } });
      if (!chat || chat.kind !== "GROUP") return NextResponse.json({ error: "Групповой чат не найден" }, { status: 404 });
      if (chat.creatorId !== userId) return NextResponse.json({ error: "Менять аватар чата может только его создатель" }, { status: 403 });
    }

    const upload = await createAttachmentUpload(userId, {
      fileName: body.fileName,
      fileSize: body.fileSize,
      mimeType: body.mimeType,
    });

    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: "attachment.upload_started",
      entity: "Attachment",
      entityId: upload.attachment.id,
      metadata: {
        purpose,
        ...(purpose !== "user_avatar" ? { chatId } : {}),
        fileName: upload.attachment.fileName,
        fileSize: upload.attachment.fileSize,
        mimeType: upload.attachment.mimeType,
      },
    });

    return NextResponse.json(upload, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось начать загрузку файла" }, { status: 400 });
  }
}
