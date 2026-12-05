import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { completeAttachmentUpload } from "@/lib/services/attachments";
import { writeAuditLog } from "@/lib/services/audit";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });

  const { id } = await context.params;
  const attachmentId = Number(id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId <= 0) {
    return NextResponse.json({ error: "Вложение не найдено" }, { status: 404 });
  }

  try {
    const attachment = await completeAttachmentUpload(attachmentId, userId);
    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: "attachment.uploaded",
      entity: "Attachment",
      entityId: attachment.id,
      metadata: {
        fileName: attachment.fileName,
        fileSize: attachment.fileSize,
        mimeType: attachment.mimeType,
      },
    });
    return NextResponse.json({ attachment });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось подтвердить загрузку файла" }, { status: 400 });
  }
}
