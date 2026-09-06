import { NextRequest, NextResponse } from "next/server";
import { getUserAttachments } from "@/lib/services/user";

export async function GET(req: NextRequest) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    const attachments = await getUserAttachments(
      userId,
      body.mimeTypes,
      body.exclude,
    );

    return NextResponse.json({ attachments }, { status: 200 });
  } catch (error) {
    console.error("Error getting attachments:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
