import { Attachment, Status, User } from "@prisma/client";
import { comparePassword, hashPassword } from "../auth/auth";
import { prisma } from "../db/prisma";
import { CreateUserDto, UpdateUserDto, UserDto } from "./dto/user";
import { UserChatsDto } from "./dto/chat";

export async function getUserById(id: number): Promise<UserDto | null> {
  try {
    const user = await prisma.user.findUnique({
      omit: {
        password: true,
      },
      where: { id },
    });
    return user;
  } catch (error) {
    throw new Error(`Error getting user: ${error}`);
  }
}

export async function getUserWithPassword(email: string): Promise<User | null> {
  try {
    const user = await prisma.user.findUnique({
      where: { email },
    });
    return user;
  } catch (error) {
    throw new Error(`Error getting user: ${error}`);
  }
}

export async function getOnlineAcquaintedUsersIds(
  userId: number,
): Promise<number[]> {
  try {
    const users = await prisma.user.findMany({
      select: { id: true },
      where: {
        chats: { some: { users: { some: { id: userId } } } },
        status: Status.ONLINE,
      },
    });
    return [...users.map((user) => user.id)];
  } catch (error) {
    throw new Error(`Error getting users: ${error}`);
  }
}

export async function searchUsers(
  query: string,
  show: number = 50,
  page: number = 0,
): Promise<UserDto[]> {
  try {
    const users = await prisma.user.fuzzySearch({
      query,
      fields: ["name", "email", "id"],
      take: show,
      skip: show * page,
    });
    return users;
  } catch (error) {
    throw new Error(`Error getting users: ${error}`);
  }
}

export async function getUserChats(id: number): Promise<UserChatsDto[]> {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id },
      include: {
        chats: {
          include: {
            messages: {
              include: {
                from: true,
                seenBy: true,
              },
              orderBy: {
                createdAt: "desc",
              },
              take: 1,
            },
          },
        },
      },
    });

    return user.chats;
  } catch (error) {
    throw new Error(`Error getting user: ${error}`);
  }
}

export async function getUserAttachments(
  id: number,
  mimeTypes: string[],
  exclude: boolean,
): Promise<Attachment[]> {
  try {
    if (exclude) {
      return await prisma.attachment.findMany({
        where: { uploaderId: id, NOT: { mimeType: { in: mimeTypes } } },
      });
    }
    return await prisma.attachment.findMany({
      where: { uploaderId: id, mimeType: { in: mimeTypes } },
    });
  } catch (error) {
    throw new Error(`Error getting user: ${error}`);
  }
}

export async function createUser(user: CreateUserDto): Promise<UserDto> {
  try {
    const createdUser = await prisma.user.create({
      data: user,
      omit: {
        password: true,
      },
    });
    return createdUser;
  } catch (error) {
    throw new Error(`Error creating user: ${error}`);
  }
}

export async function updateUser(id: number, user: UpdateUserDto) {
  try {
    if (user.password) {
      if (!user.previousPassword) {
        throw new Error("Previous password is required");
      }
      const realUser = await prisma.user.findUniqueOrThrow({
        where: { id },
      });
      const isPasswordValid = await comparePassword(
        realUser.password,
        user.previousPassword,
      );
      if (!isPasswordValid) {
        throw new Error("Invalid password");
      }
      user.password = await hashPassword(user.password);
    }
    await prisma.user.update({
      where: { id },
      data: user,
    });
  } catch (error) {
    throw new Error(`Error updating user: ${error}`);
  }
}

export async function deleteUser(id: number) {
  try {
    prisma.user.delete({ where: { id } });
  } catch (error) {
    throw new Error(`Error deleting user: ${error}`);
  }
}
