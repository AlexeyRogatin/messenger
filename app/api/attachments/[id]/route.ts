import {
  getAttachment,
  finalizeAttachment,
  deleteAttachment,
} from "@/lib/services/attachments";
import { getUserById } from "@/lib/services/user";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    const attachment = await getAttachment(Number(params.id));

    if (!attachment) {
      return NextResponse.json(
        { error: "Attachment not found" },
        { status: 404 },
      );
    }

    if (attachment.fileSize > 0) {
      return NextResponse.json(
        { error: "Attachment already finalized" },
        { status: 400 },
      );
    }

    if (attachment.uploaderId !== userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const updatedAttachment = await finalizeAttachment(
      attachment.id,
      body.fileSize,
    );

    return NextResponse.json({ updatedAttachment }, { status: 200 });
  } catch (error) {
    console.error("Error creating attachment:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const attachment = await getAttachment(Number(params.id));

    if (!attachment) {
      return NextResponse.json(
        { error: "Attachment not found" },
        { status: 404 },
      );
    }

    const user = await getUserById(userId);

    if (attachment.uploaderId !== userId && user?.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    deleteAttachment(Number(params.id));
  } catch (error) {
    console.error("Error creating attachment:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
