"use client";

import { Crown, Pencil, Share2, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatDto, ChatJoinRequestDto, FriendDto, UserDto } from "@/lib/contracts";
import { UserContextMenu } from "./chat-list";
import { AvatarImage, UserLine } from "./shared";
import { getChatTitle } from "./utils";

export function ChatDetails({
  chat,
  userId,
  friends,
  joinRequests,
  onClose,
  onOpenSettings,
  onShareInviteLink,
  onPickChatAvatar,
  onRemoveChatAvatar,
  uploadingChatAvatar,
  detailSearch,
  onDetailSearchChange,
  onToggleSearch,
  detailResults,
  onAddUser,
  onSendFriendRequest,
  onOpenDirectChat,
  onRemoveFriend,
  onRespondJoinRequest,
  onRemoveMember,
  onDeleteChat,
}: {
  chat: ChatDto;
  userId: number;
  friends: FriendDto[];
  joinRequests: ChatJoinRequestDto[];
  onClose: () => void;
  onOpenSettings: () => void;
  onShareInviteLink: () => void;
  onPickChatAvatar: () => void;
  onRemoveChatAvatar: () => void;
  uploadingChatAvatar: boolean;
  detailSearch: string;
  onDetailSearchChange: (value: string) => void;
  onToggleSearch: () => void;
  detailResults: UserDto[];
  onAddUser: (userId: number) => void;
  onSendFriendRequest: (userId: number) => void;
  onOpenDirectChat: (userId: number) => void;
  onRemoveFriend: (userId: number) => void;
  onRespondJoinRequest: (requestId: number, action: "accept" | "decline") => void;
  onRemoveMember: (userId: number) => void;
  onDeleteChat: () => void;
}) {
  const myMembership = chat.members.find((member) => member.userId === userId);
  const canManage = myMembership?.role === "OWNER" || myMembership?.role === "ADMIN";
  const isCreator = chat.creatorId === userId;
  const avatar = chat.kind === "DIRECT" ? chat.members.find((member) => member.userId !== userId)?.user.avatar ?? null : chat.icon;

  return (
    <aside className="absolute inset-y-16 right-0 z-20 flex w-full max-w-[340px] flex-col border-l bg-card shadow-xl md:static md:inset-auto md:shadow-none">
      <div className="flex h-[68px] items-center justify-between border-b px-4">
        <h3 className="font-semibold">Информация о чате</h3>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Закрыть">
          <X className="size-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-5 text-center">
          <div className="mx-auto flex justify-center">
            <AvatarImage attachment={avatar} label={getChatTitle(chat, userId)} sizeClassName="size-20" rounded="rounded-2xl" />
          </div>
          <p className="mt-3 font-semibold">{getChatTitle(chat, userId)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {chat.description || (chat.visibility === "PUBLIC" ? "Открытый чат" : chat.visibility === "REQUEST" ? "Вступление по заявке" : "Закрытый чат")}
          </p>
        </div>

        {chat.kind === "GROUP" && isCreator && (
          <div className="mb-4 flex gap-2">
            <Button variant="outline" className="flex-1" disabled={uploadingChatAvatar} onClick={onPickChatAvatar}>
              {uploadingChatAvatar ? "Загрузка…" : chat.icon ? "Изменить аватар" : "Добавить аватар"}
            </Button>
            {chat.icon && <Button variant="outline" disabled={uploadingChatAvatar} onClick={onRemoveChatAvatar}>Убрать</Button>}
          </div>
        )}

        {chat.kind === "GROUP" && canManage && (
          <Button variant="outline" className="mb-2 w-full" onClick={onOpenSettings}>
            <Pencil className="mr-2 size-4" />
            Настроить чат
          </Button>
        )}

        {chat.kind === "GROUP" && (
          <Button variant="outline" className="mb-5 w-full" onClick={onShareInviteLink}>
            <Share2 className="mr-2 size-4" />
            Поделиться приглашением
          </Button>
        )}

        {chat.visibility === "REQUEST" && isCreator && (
          <section className="mb-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold">Заявки на вступление</p>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">{joinRequests.length}</span>
            </div>
            {joinRequests.length ? joinRequests.map((request) => (
              <div key={request.id} className="mb-2 rounded-xl border p-3">
                <UserLine name={request.user.name} subtitle={request.user.email} status={request.user.status} avatar={request.user.avatar} />
                <div className="mt-3 flex gap-2">
                  <Button size="sm" className="flex-1" onClick={() => onRespondJoinRequest(request.id, "accept")}>Принять</Button>
                  <Button size="sm" variant="outline" className="flex-1" onClick={() => onRespondJoinRequest(request.id, "decline")}>Отклонить</Button>
                </div>
              </div>
            )) : <p className="text-xs text-muted-foreground">Новых заявок пока нет.</p>}
          </section>
        )}

        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold">Участники ({chat.members.length})</p>
          {chat.kind === "GROUP" && (
            <Button size="sm" variant="ghost" onClick={onToggleSearch} aria-label="Пригласить участника">
              <UserPlus className="size-4" />
            </Button>
          )}
        </div>

        {chat.kind === "GROUP" && (
          <>
            <Input className="mb-3" placeholder="Найти пользователя для приглашения" value={detailSearch} onChange={(event) => onDetailSearchChange(event.target.value)} />
            {detailResults.map((item) => (
              <div key={item.id} className="mb-2 flex items-center justify-between gap-2">
                <UserContextMenu
                  isFriend={friends.some((friend) => friend.id === item.id)}
                  canAddFriend={!friends.some((friend) => friend.id === item.id)}
                  onMessage={() => { if (friends.some((friend) => friend.id === item.id)) onOpenDirectChat(item.id); }}
                  onAddFriend={() => onSendFriendRequest(item.id)}
                  onRemoveFriend={() => onRemoveFriend(item.id)}
                >
                  <UserLine name={item.name} subtitle={item.email} status={item.status} avatar={item.avatar} />
                </UserContextMenu>
                <Button size="sm" variant="outline" onClick={() => onAddUser(item.id)}>Пригласить</Button>
              </div>
            ))}
          </>
        )}

        {chat.members.map((member) => {
          const isFriend = friends.some((friend) => friend.id === member.userId);
          const person = (
            <UserLine
              name={member.user.name}
              subtitle={member.role === "OWNER" ? "Создатель" : member.role === "ADMIN" ? "Администратор" : "Участник"}
              status={member.user.status}
              avatar={member.user.avatar}
            />
          );
          return (
            <div key={member.id} className="flex items-center justify-between gap-2 rounded-lg py-2">
              <div className="min-w-0 flex-1">
                {member.userId === userId ? (
                  <UserLine name={member.user.name} subtitle="Вы" status={member.user.status} avatar={member.user.avatar} />
                ) : (
                  <UserContextMenu
                    isFriend={isFriend}
                    canAddFriend={!isFriend}
                    onMessage={() => { if (isFriend) onOpenDirectChat(member.userId); }}
                    onAddFriend={() => onSendFriendRequest(member.userId)}
                    onRemoveFriend={() => onRemoveFriend(member.userId)}
                  >
                    {person}
                  </UserContextMenu>
                )}
              </div>
              <div className="flex items-center gap-1">
                {member.role === "OWNER" && <Crown className="size-4 text-amber-500" />}
                {member.userId !== userId && canManage && (
                  <Button size="icon" variant="ghost" aria-label="Исключить участника" onClick={() => onRemoveMember(member.userId)}>
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}

        {myMembership?.role === "OWNER" ? (
          <Button variant="destructive" className="mt-5 w-full" onClick={onDeleteChat}>Удалить чат</Button>
        ) : (
          <Button variant="outline" className="mt-5 w-full" onClick={() => onRemoveMember(userId)}>Покинуть чат</Button>
        )}
      </div>
    </aside>
  );
}
