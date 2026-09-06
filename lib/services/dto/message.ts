import { Message } from "@prisma/client";
import { UserDto } from "./user";

export type MessageDto = Message & {
  from: UserDto;
  seenBy: UserDto[];
};

export type CreateMessageDto = Pick<Message, "text"> & {
  attachments: number[];
};

export type UpdateMessageDto = Partial<CreateMessageDto>;
