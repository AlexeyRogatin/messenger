import { Chat, User } from "@prisma/client";
import { UserDto } from "./user";

export type ChatDto = UserChatsDto & { users: User[] };

export type UserChatsDto = Chat;

export type CreateChatDto = Pick<Chat, "name" | "description"> & {
  iconId: number;
  users: UserDto["id"][];
};

export type UpdateChatDto = Partial<CreateChatDto>;
