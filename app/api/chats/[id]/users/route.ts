import { getChat, setChatUsers } from "@/lib/services/chat";
import { getUserById } from "@/lib/services/user";
import { NextRequest, NextResponse } from "next/server";

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await getUserById(userId);

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const chat = await getChat(Number(params.id));

    if (chat.creatorId !== userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    if (!body.userIds) {
      return NextResponse.json({ error: "Missing userIds" }, { status: 400 });
    }

    await setChatUsers(Number(params.id), body.userIds);

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Error setting chat users:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
