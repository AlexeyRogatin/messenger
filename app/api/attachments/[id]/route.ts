import { NextRequest, NextResponse } from "next/server";
import { getRequestUserId } from "@/lib/server/request";
import {
  createAttachmentDownloadUrl,
  deleteAttachmentForUser,
  getAttachmentForUser,
  readAttachmentFile,
} from "@/lib/services/attachments";
import { isS3Storage } from "@/lib/storage";
import { writeAuditLog } from "@/lib/services/audit";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });

  const { id } = await context.params;
  const attachmentId = Number(id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId <= 0) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }

  const result = await getAttachmentForUser(attachmentId, userId);
  if (!result) return NextResponse.json({ error: "Файл не найден" }, { status: 404 });

  if (isS3Storage()) {
    try {
      const url = await createAttachmentDownloadUrl(
        result.fileKey,
        result.attachment.fileName,
        result.attachment.mimeType,
      );
      if (!url) return NextResponse.json({ error: "Хранилище недоступно" }, { status: 503 });
      return NextResponse.redirect(url, 307);
    } catch {
      return NextResponse.json({ error: "Не удалось получить ссылку на файл" }, { status: 502 });
    }
  }

  try {
    const data = await readAttachmentFile(result.filePath);
    const range = request.headers.get("range");
    const previewable = result.attachment.mimeType.startsWith("image/")
      || result.attachment.mimeType.startsWith("video/")
      || result.attachment.mimeType.startsWith("audio/");
    const disposition = previewable ? "inline" : "attachment";
    const headers = new Headers({
      "Content-Type": result.attachment.mimeType || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(result.attachment.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    });

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) {
        headers.set("Content-Range", `bytes */${data.byteLength}`);
        return new Response(null, { status: 416, headers });
      }
      const suffixLength = match[1] ? 0 : Number(match[2]);
      const start = match[1] ? Number(match[1]) : Math.max(0, data.byteLength - suffixLength);
      const end = match[2] && match[1] ? Math.min(Number(match[2]), data.byteLength - 1) : data.byteLength - 1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= data.byteLength || end < start || suffixLength <= 0 && !match[1] && match[2]) {
        headers.set("Content-Range", `bytes */${data.byteLength}`);
        return new Response(null, { status: 416, headers });
      }
      const chunk = data.subarray(start, end + 1);
      headers.set("Content-Length", String(chunk.byteLength));
      headers.set("Content-Range", `bytes ${start}-${end}/${data.byteLength}`);
      return new Response(new Uint8Array(chunk), { status: 206, headers });
    }

    headers.set("Content-Length", String(data.byteLength));
    return new Response(new Uint8Array(data), { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Файл не найден на сервере" }, { status: 404 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const userId = getRequestUserId(request);
  if (!userId) return NextResponse.json({ error: "Необходима авторизация" }, { status: 401 });
  const { id } = await context.params;
  const attachmentId = Number(id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId <= 0) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  }

  try {
    const previous = await getAttachmentForUser(attachmentId, userId);
    await deleteAttachmentForUser(attachmentId, userId);
    await writeAuditLog({
      actorId: userId,
      source: "USER",
      action: "attachment.deleted",
      entity: "Attachment",
      entityId: attachmentId,
      metadata: {
        deletedEntity: previous ? {
          id: previous.attachment.id,
          fileName: previous.attachment.fileName,
          fileSize: previous.attachment.fileSize,
          mimeType: previous.attachment.mimeType,
        } : null,
      },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Не удалось удалить файл" }, { status: 400 });
  }
}
