import { getChat } from "@/lib/services/chat";
import {
  deleteMessage,
  getMessage,
  updateMessage,
} from "@/lib/services/message";
import { NextRequest, NextResponse } from "next/server";

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string; chatId: string } },
) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chat = await getChat(Number(params.chatId));

    if (chat.users.every((user) => user.id !== userId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = await getMessage(Number(params.id));

    if (message.fromId !== userId || message.chatId !== Number(params.chatId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    await updateMessage(Number(params.id), body);

    return NextResponse.json({ body }, { status: 200 });
  } catch (error) {
    console.error("Error updating message:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string; chatId: string } },
) {
  try {
    const requestHeaders = new Headers(req.headers);
    const userId = Number(requestHeaders.get("x-user-id"));

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chat = await getChat(Number(params.chatId));

    if (chat.users.every((user) => user.id !== userId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const message = await getMessage(Number(params.id));

    if (message.fromId !== userId || message.chatId !== Number(params.chatId)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await deleteMessage(Number(params.id));

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Error deleting message:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
