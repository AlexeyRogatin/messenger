import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_EXPIRY = "1d";

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters");
  return secret;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(
  password: string,
  hashed: string,
): Promise<boolean> {
  return bcrypt.compare(password, hashed);
}

export async function generateToken(userId: number, sessionVersion = 0): Promise<string> {
  return jwt.sign({ userId, sessionVersion }, getSecret(), { expiresIn: JWT_EXPIRY });
}

export async function verifyToken(token: string): Promise<{ userId: number; sessionVersion: number }> {
  try {
    const decoded = jwt.verify(token, getSecret());
    if (typeof decoded !== "object" || decoded === null) throw new Error("Invalid token payload");
    const userId = Number(decoded.userId);
    const sessionVersion = Number(decoded.sessionVersion ?? 0);
    if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(sessionVersion) || sessionVersion < 0) {
      throw new Error("Invalid token payload");
    }
    return { userId, sessionVersion };
  } catch {
    throw new Error("Invalid token");
  }
}
