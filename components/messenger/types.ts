import type { AttachmentDto, ChatVisibility } from "@/lib/contracts";

export type SidebarTab = "chats" | "friends" | "discover" | "invites";

export type DiscoverChat = {
  id: number;
  name: string | null;
  description: string | null;
  visibility: ChatVisibility;
  icon: AttachmentDto | null;
  _count: { members: number; messages: number };
  createdBy: { id: number; name: string };
  joinRequests: Array<{ status: "PENDING" | "ACCEPTED" | "DECLINED" }>;
};
