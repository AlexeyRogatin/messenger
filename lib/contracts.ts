export type PresenceStatus = "OFFLINE" | "ONLINE" | "AWAY";
export type UserRole = "USER" | "ADMIN";
export type ChatVisibility = "PUBLIC" | "PRIVATE" | "REQUEST";
export type ChatKind = "GROUP" | "DIRECT";
export type ChatMemberRole = "OWNER" | "ADMIN" | "MEMBER";
export type RequestStatus = "PENDING" | "ACCEPTED" | "DECLINED";

export interface UserDto {
  id: number;
  email: string;
  name: string;
  avatarId: number | null;
  avatar: AttachmentDto | null;
  status: PresenceStatus;
  role: UserRole;
  lastSeenAt: string | Date | null;
  createdAt: string | Date;
}

export interface AdminUserDto {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: PresenceStatus;
  isBanned: boolean;
  bannedAt: string | Date | null;
  bannedReason: string | null;
}

export interface ChatMemberDto {
  id: number;
  userId: number;
  role: ChatMemberRole;
  joinedAt: string | Date;
  user: Pick<UserDto, "id" | "name" | "status" | "role" | "avatarId" | "avatar">;
}

export type ChatActivityKind = "idle" | "typing" | "choosing_emoji" | "choosing_attachment";
export type ChatMembershipEventKind = "MEMBER_ADDED" | "MEMBER_LEFT" | "MEMBER_REMOVED";

export interface ChatSystemEventDto {
  kind: ChatMembershipEventKind;
  actorId: number;
  actorName: string;
  targetId: number;
  targetName: string;
}

export interface MessageDto {
  id: number;
  text: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  editedAt: string | Date | null;
  isSystem: boolean;
  systemEvent: ChatSystemEventDto | null;
  chatId: number;
  fromId: number;
  from: Pick<UserDto, "id" | "name" | "status" | "avatarId" | "avatar">;
  seenBy: Pick<UserDto, "id" | "name">[];
  attachments: AttachmentDto[];
  reactions: MessageReactionDto[];
}

export interface MessageReactionDto {
  emoji: string;
  userId: number;
}

export interface AttachmentDto {
  id: number;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string | Date;
}

export interface ChatDto {
  id: number;
  name: string | null;
  description: string | null;
  iconId: number | null;
  icon: AttachmentDto | null;
  creatorId: number;
  visibility: ChatVisibility;
  kind: ChatKind;
  directKey: string | null;
  inviteCode: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  members: ChatMemberDto[];
  messages: MessageDto[];
  memberCount: number;
}

export interface FriendRequestDto {
  id: number;
  status: RequestStatus;
  createdAt: string | Date;
  sender: Pick<UserDto, "id" | "name" | "email" | "status" | "avatarId" | "avatar">;
  receiver: Pick<UserDto, "id" | "name" | "email" | "status" | "avatarId" | "avatar">;
}

export interface FriendDto {
  id: number;
  name: string;
  email: string;
  avatarId: number | null;
  avatar: AttachmentDto | null;
  status: PresenceStatus;
}

export interface ChatInviteDto {
  id: number;
  status: RequestStatus;
  createdAt: string | Date;
  chat: Pick<ChatDto, "id" | "name" | "visibility" | "icon">;
  inviter: Pick<UserDto, "id" | "name">;
}

export interface ChatJoinRequestDto {
  id: number;
  status: RequestStatus;
  createdAt: string | Date;
  user: Pick<UserDto, "id" | "name" | "email" | "status" | "avatarId" | "avatar">;
}

export interface AuditLogDto {
  id: number;
  source: string;
  action: string;
  entity: string | null;
  entityId: string | null;
  metadata: unknown;
  ipAddress: string | null;
  createdAt: string | Date;
  actor: (Pick<UserDto, "id" | "name" | "email"> & { role?: UserRole }) | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload extends LoginPayload {
  name: string;
}

export interface SocketMessageReactions {
  chatId: number;
  messageId: number;
  reactions: MessageReactionDto[];
}

export interface SocketChatActivity {
  chatId: number;
  userId: number;
  userName?: string;
  activity: ChatActivityKind;
}

export interface SocketChatRead {
  chatId: number;
  userId: number;
  reader: Pick<UserDto, "id" | "name">;
  messageIds: number[];
}
