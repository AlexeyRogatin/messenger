import { searchUsers } from "@/lib/services/user";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (!body?.query) {
    return NextResponse.json({ error: "Missing query" }, { status: 400 });
  }

  try {
    const users = await searchUsers(body.query, body.show, body.page);
    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    console.error("Error searching users:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
