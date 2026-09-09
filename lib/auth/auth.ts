import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_EXPIRY = "1d";

function getSecret() {
  return process.env.JWT_SECRET || "your-secret-key-change-me";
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

export async function generateToken(userId: number): Promise<string> {
  return jwt.sign({ userId }, getSecret(), { expiresIn: JWT_EXPIRY });
}

export async function verifyToken(token: string): Promise<{ userId: number }> {
  try {
    const decoded = jwt.verify(token, getSecret()) as { userId: number };
    return decoded;
  } catch (error) {
    throw new Error(`Invalid token ${error}`);
  }
}
