import { NextRequest, NextResponse } from "next/server";
import { generatePresignedUploadUrl } from "@/lib/db/s3";
import { randomUUID } from "crypto";
import { createAttachmentDraft } from "@/lib/services/attachments";

export async function POST(req: NextRequest) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const fileKey = `uploads/${randomUUID()}-${body.fileName}`;
    const uploadUrl = await generatePresignedUploadUrl(fileKey, body.mimeType);

    const attachment = await createAttachmentDraft(userId, body);

    return NextResponse.json({
      uploadUrl,
      fileKey,
      attachmentId: attachment.id,
    });
  } catch (error) {
    console.error("Error creating attachment:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
