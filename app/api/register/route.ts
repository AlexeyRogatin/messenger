import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth/auth";
import { createUser, getUserWithPassword } from "@/lib/services/user";

export async function POST(req: NextRequest) {
  try {
    const { email, password, name } = await req.json();

    if (!email || !password || !name) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const existingUser = await getUserWithPassword(email);
    if (existingUser) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 409 },
      );
    }

    const hashedPassword = await hashPassword(password);
    const user = await createUser({ email, password: hashedPassword, name });

    return NextResponse.json(
      { user: { id: user.id, email, name } },
      { status: 201 },
    );
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
