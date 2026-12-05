import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import { writeLocalAttachmentUpload, MAX_ATTACHMENT_SIZE_BYTES } from "@/lib/services/attachments";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });

  const { id } = await context.params;
  const attachmentId = Number(id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId <= 0) {
    return NextResponse.json({ error: "Вложение не найдено" }, { status: 404 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_ATTACHMENT_SIZE_BYTES) {
    return NextResponse.json({ error: "Максимальный размер файла — 50 МБ" }, { status: 413 });
  }

  try {
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.byteLength > MAX_ATTACHMENT_SIZE_BYTES) {
      return NextResponse.json({ error: "Максимальный размер файла — 50 МБ" }, { status: 413 });
    }
    await writeLocalAttachmentUpload(
      attachmentId,
      userId,
      data,
      request.headers.get("content-type") || "application/octet-stream",
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось сохранить файл" }, { status: 400 });
  }
}
