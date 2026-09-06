import { User } from "@prisma/client";

export type LoginDto = Pick<User, "email" | "password">;

export type UserDto = Omit<
  User,
  "email" | "password" | "sentMessages" | "seenMessages"
>;

export type CreateUserDto = Pick<User, "email" | "password" | "name">;

export type UpdateUserDto = Partial<
  Pick<User, "email" | "password" | "name" | "status"> & {
    previousPassword: string;
  }
>;
