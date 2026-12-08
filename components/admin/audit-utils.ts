import { auditActions } from "./constants";

export function formatAuditAction(action: string) {
  return auditActions[action] ?? action.replace(/[._]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatEntityName(entity: string | null) {
  const names: Record<string, string> = { User: "Пользователь", Chat: "Чат", Message: "Сообщение", Attachment: "Вложение", FriendRequest: "Заявка в друзья", ChatInvite: "Приглашение" };
  return entity ? names[entity] ?? entity : "Событие";
}
