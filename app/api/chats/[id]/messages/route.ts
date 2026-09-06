import { getChat } from "@/lib/services/chat";
import { createMessage } from "@/lib/services/message";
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

    const chat = await getChat(Number(params.id));

    if (chat.users.every((user) => user.id !== userId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    await createMessage(Number(params.id), userId, body);

    return NextResponse.json({ body }, { status: 200 });
  } catch (error) {
    console.error("Error creating message:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
