import type { ChatDto } from "@/lib/contracts";

export function getChatTitle(chat: ChatDto, userId: number) {
  if (chat.kind === "DIRECT") return chat.members.find((member) => member.userId !== userId)?.user.name || chat.name || "Личный диалог";
  return chat.name || "Без названия";
}
