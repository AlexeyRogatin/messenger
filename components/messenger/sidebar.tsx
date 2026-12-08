"use client";

import { Archive, Compass, Globe2, MessageCircle, Plus, Search, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ChatDto, ChatInviteDto, FriendDto, FriendRequestDto, UserDto } from "@/lib/contracts";
import { ChatContextMenu, ChatRow, SidebarTabButton, UserContextMenu } from "./chat-list";
import { AvatarImage, EmptyState, UserLine } from "./shared";
import type { DiscoverChat, SidebarTab } from "./types";

export function MessengerSidebar({
  user,
  chats,
  friends,
  friendRequests,
  friendSearch,
  friendSearchResults,
  discoverQuery,
  discoverChats,
  pendingIncoming,
  chatInvites,
  tab,
  selectedChatId,
  showMobileChat,
  onTabChange,
  onFriendSearchChange,
  onDiscoverQueryChange,
  onCreateChat,
  onSelectChat,
  onOpenChatSettings,
  onLeaveChat,
  onDeleteChat,
  onShareInviteLink,
  onSendFriendRequest,
  onOpenDirectChat,
  onRemoveFriend,
  onJoinDiscoveredChat,
  onRespondFriendRequest,
  onRespondChatInvite,
}: {
  user: UserDto;
  chats: ChatDto[];
  friends: FriendDto[];
  friendRequests: FriendRequestDto[];
  friendSearch: string;
  friendSearchResults: UserDto[];
  discoverQuery: string;
  discoverChats: DiscoverChat[];
  pendingIncoming: FriendRequestDto[];
  chatInvites: ChatInviteDto[];
  tab: SidebarTab;
  selectedChatId: number | null;
  showMobileChat: boolean;
  onTabChange: (tab: SidebarTab) => void;
  onFriendSearchChange: (value: string) => void;
  onDiscoverQueryChange: (value: string) => void;
  onCreateChat: () => void;
  onSelectChat: (chat: ChatDto) => void;
  onOpenChatSettings: (chat: ChatDto) => void;
  onLeaveChat: (chat: ChatDto) => void;
  onDeleteChat: (chat: ChatDto) => void;
  onShareInviteLink: (chat: ChatDto) => void;
  onSendFriendRequest: (userId: number) => void;
  onOpenDirectChat: (userId: number) => void;
  onRemoveFriend: (userId: number) => void;
  onJoinDiscoveredChat: (chatId: number) => void;
  onRespondFriendRequest: (requestId: number, action: "accept" | "decline") => void;
  onRespondChatInvite: (inviteId: number, action: "accept" | "decline") => void;
}) {
  return (
    <aside className={`${showMobileChat ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r bg-card md:w-[320px] lg:w-[360px]`}>
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <div><h1 className="text-lg font-semibold">Сообщения</h1><p className="text-xs text-muted-foreground">{chats.length} чатов · {friends.length} друзей</p></div>
        <Button size="icon" onClick={onCreateChat} aria-label="Создать чат"><Plus className="size-4" /></Button>
      </div>
      <nav className="grid grid-cols-4 gap-1 px-3 pb-3">
        <SidebarTabButton active={tab === "chats"} onClick={() => onTabChange("chats")} icon={<MessageCircle />} label="Чаты" />
        <SidebarTabButton active={tab === "friends"} onClick={() => onTabChange("friends")} icon={<Users />} label="Друзья" />
        <SidebarTabButton active={tab === "discover"} onClick={() => onTabChange("discover")} icon={<Compass />} label="Обзор" />
        <SidebarTabButton active={tab === "invites"} onClick={() => onTabChange("invites")} icon={<Archive />} label="Заявки" count={pendingIncoming.length + chatInvites.length} />
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {tab === "chats" && <>
          {chats.length ? chats.map((chat) => <ChatContextMenu key={chat.id} chat={chat} userId={user.id} onOpen={() => onSelectChat(chat)} onEdit={() => onOpenChatSettings(chat)} onLeave={() => onLeaveChat(chat)} onDelete={() => onDeleteChat(chat)} onShare={() => onShareInviteLink(chat)}><ChatRow chat={chat} userId={user.id} active={selectedChatId === chat.id} onClick={() => onSelectChat(chat)} /></ChatContextMenu>) : <EmptyState title="Пока нет чатов" text="Создайте первый чат или найдите открытый в обзоре." />}
        </>}
        {tab === "friends" && <>
          <div className="mb-4 space-y-2 px-2">
            <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Найти пользователя по имени или email" value={friendSearch} onChange={(event) => onFriendSearchChange(event.target.value)} /></div>
            {friendSearch.trim().length >= 2 && <div className="rounded-xl border bg-background p-2">
              {friendSearchResults.length ? friendSearchResults.map((item) => {
                const isFriend = friends.some((friend) => friend.id === item.id);
                const existingRequest = friendRequests.find((request) => (request.sender.id === user.id && request.receiver.id === item.id) || (request.receiver.id === user.id && request.sender.id === item.id));
                const incoming = existingRequest?.receiver.id === user.id;
                return <UserContextMenu
                  key={item.id}
                  isFriend={isFriend}
                  canAddFriend={!isFriend && !existingRequest}
                  onMessage={() => { if (isFriend) onOpenDirectChat(item.id); }}
                  onAddFriend={() => onSendFriendRequest(item.id)}
                  onRemoveFriend={() => onRemoveFriend(item.id)}
                >
                  <div className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg p-2 hover:bg-muted">
                    <div className="min-w-0 flex-1"><UserLine name={item.name} subtitle={item.email} status={item.status} avatar={item.avatar} /></div>
                    {isFriend ? <span className="shrink-0 text-[10px] text-muted-foreground">Уже друзья</span> : existingRequest ? <span className="shrink-0 text-[10px] text-muted-foreground">{incoming ? "Есть входящая заявка" : "Заявка отправлена"}</span> : <Button size="sm" variant="outline" onClick={() => onSendFriendRequest(item.id)}><UserPlus className="mr-1 size-3.5" />Добавить</Button>}
                  </div>
                </UserContextMenu>;
              }) : <p className="p-2 text-sm text-muted-foreground">Пользователи не найдены</p>}
            </div>}
            {friendSearch.trim().length > 0 && friendSearch.trim().length < 2 && <p className="px-1 text-xs text-muted-foreground">Введите не менее двух символов</p>}
          </div>
          {friends.length ? friends.map((friend) => <UserContextMenu key={friend.id} isFriend onMessage={() => onOpenDirectChat(friend.id)} onRemoveFriend={() => onRemoveFriend(friend.id)}>
            <div className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-3 hover:bg-muted">
              <div className="min-w-0 flex-1"><UserLine name={friend.name} subtitle={friend.email} status={friend.status} avatar={friend.avatar} /></div>
              <Button size="sm" variant="ghost" className="shrink-0" onClick={() => onOpenDirectChat(friend.id)} aria-label={`Написать ${friend.name}`}><MessageCircle className="size-4" /></Button>
            </div>
          </UserContextMenu>) : <EmptyState title="Друзей пока нет" text="Найдите пользователя выше и отправьте заявку в друзья." />}
        </>}
        {tab === "discover" && <>
          <div className="px-2 pb-3"><Input value={discoverQuery} onChange={(event) => onDiscoverQueryChange(event.target.value)} placeholder="Поиск чатов" /></div>
          {discoverChats.length ? discoverChats.map((chat) => <div key={chat.id} className="mb-2 rounded-xl border p-3"><div className="flex items-start justify-between gap-2"><div className="flex size-10 shrink-0 items-center justify-center"><AvatarImage attachment={chat.icon} label={chat.name || "Чат"} sizeClassName="size-10" /></div><div className="min-w-0"><p className="truncate font-medium">{chat.name || "Без названия"}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{chat.description || (chat.visibility === "REQUEST" ? "Вступление после одобрения создателем" : "Открытый чат")}</p><p className="mt-2 text-[11px] text-muted-foreground">{chat._count.members} участников · {chat.visibility === "REQUEST" ? "вступление по заявке" : "открытый доступ"} · создал {chat.createdBy.name}</p></div><Globe2 className="size-4 shrink-0 text-muted-foreground" /></div><Button size="sm" className="mt-3 w-full" disabled={chat.joinRequests.some((request) => request.status === "PENDING")} onClick={() => onJoinDiscoveredChat(chat.id)}>{chat.joinRequests.some((request) => request.status === "PENDING") ? "Заявка отправлена" : chat.visibility === "REQUEST" ? "Подать заявку" : "Вступить"}</Button></div>) : <EmptyState title="Чаты не найдены" text="Измените запрос или создайте чат с открытым доступом либо вступлением по заявке." />}
        </>}
        {tab === "invites" && <>
          {pendingIncoming.length > 0 && <section className="mb-4"><p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Заявки в друзья</p>{pendingIncoming.map((request) => <div key={request.id} className="mb-2 rounded-xl border p-3"><UserLine name={request.sender.name} subtitle={request.sender.email} status={request.sender.status} avatar={request.sender.avatar} /><div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={() => onRespondFriendRequest(request.id, "accept")}>Принять</Button><Button size="sm" variant="outline" className="flex-1" onClick={() => onRespondFriendRequest(request.id, "decline")}>Отклонить</Button></div></div>)}</section>}
          {chatInvites.length > 0 && <section><p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Приглашения в чаты</p>{chatInvites.map((invite) => <div key={invite.id} className="mb-2 flex items-start gap-3 rounded-xl border p-3"><AvatarImage attachment={invite.chat.icon} label={invite.chat.name || "Чат"} sizeClassName="size-10" rounded="rounded-xl" /><div className="min-w-0 flex-1"><p className="font-medium">{invite.chat.name || "Групповой чат"}</p><p className="mt-1 text-xs text-muted-foreground">Приглашение от {invite.inviter.name}{invite.chat.visibility === "REQUEST" ? " · доступ после одобрения" : ""}</p><div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={() => onRespondChatInvite(invite.id, "accept")}>Принять</Button><Button size="sm" variant="outline" className="flex-1" onClick={() => onRespondChatInvite(invite.id, "decline")}>Отклонить</Button></div></div></div>)}</section>}
          {!pendingIncoming.length && !chatInvites.length && <EmptyState title="Нет новых заявок" text="Здесь появятся заявки в друзья и приглашения в закрытые чаты." />}
        </>}
      </div>
    </aside>
  );
}
