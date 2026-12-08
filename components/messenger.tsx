"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { io, Socket } from "socket.io-client";
import {
  ArrowLeft,
  MessageCircle,
  PanelRight,
  Paperclip,
  Plus,
  Search,
  Send,
  Share2,
  X,
} from "lucide-react";
import { ChatDetails } from "@/components/messenger/chat-details";
import { CreateChatDialog, EditChatDialog, ProfileSettingsDialog } from "@/components/messenger/dialogs";
import { EmojiPicker } from "@/components/messenger/emoji-picker";
import { MessageBubble } from "@/components/messenger/message-bubble";
import { SOCKET_URL, activityLabels } from "@/components/messenger/constants";
import { AvatarImage } from "@/components/messenger/shared";
import type { DiscoverChat, SidebarTab } from "@/components/messenger/types";
import { getChatTitle } from "@/components/messenger/utils";
import { formatDayLabel, formatFileSize, formatTime, isSameDay } from "@/lib/format";
import { MessengerHeader } from "@/components/messenger/header";
import { MessengerSidebar } from "@/components/messenger/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import {
  ApiError,
  apiCreateChat,
  apiCreateDirectChat,
  apiDeleteAttachment,
  apiDeleteChat,
  apiDeleteMessage,
  apiDiscoverChats,
  apiGetChat,
  apiGetChatInvites,
  apiGetChatJoinRequests,
  apiGetChats,
  apiGetFriendRequests,
  apiGetFriends,
  apiGetMessages,
  apiInviteToChat,
  apiJoinPublicChat,
  apiLogout,
  apiRemoveChatMember,
  apiRespondChatInvite,
  apiRespondChatJoinRequest,
  apiRespondFriendRequest,
  apiRemoveFriend,
  apiSearchMessages,
  apiSearchUsers,
  apiSendFriendRequest,
  apiToggleMessageReaction,
  apiUpdateChat,
  apiUpdateMessage,
  apiUpdateProfile,
  apiUploadAttachment,
  apiUploadAvatar,
  apiWhoami,
} from "@/lib/api";
import type {
  AttachmentDto,
  ChatDto,
  ChatInviteDto,
  ChatJoinRequestDto,
  ChatVisibility,
  FriendDto,
  FriendRequestDto,
  MessageDto,
  ChatActivityKind,
  SocketChatActivity,
  SocketChatRead,
  SocketMessageReactions,
  UserDto,
} from "@/lib/contracts";

export function Messenger() {
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [chats, setChats] = useState<ChatDto[]>([]);
  const [selectedChat, setSelectedChat] = useState<ChatDto | null>(null);
  const [urlChatId, setUrlChatId] = useState<number | null>(null);
  const [urlChatReady, setUrlChatReady] = useState(false);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [unreadAnchorId, setUnreadAnchorId] = useState<number | null>(null);
  const [friends, setFriends] = useState<FriendDto[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequestDto[]>([]);
  const [chatInvites, setChatInvites] = useState<ChatInviteDto[]>([]);
  const [joinRequests, setJoinRequests] = useState<ChatJoinRequestDto[]>([]);
  const [discoverChats, setDiscoverChats] = useState<DiscoverChat[]>([]);
  const [tab, setTab] = useState<SidebarTab>("chats");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [friendSearch, setFriendSearch] = useState("");
  const [friendSearchResults, setFriendSearchResults] = useState<UserDto[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentDto[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [chatActivities, setChatActivities] = useState<Array<{ userId: number; userName: string; activity: ChatActivityKind }>>([]);
  const [discoverQuery, setDiscoverQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editingChat, setEditingChat] = useState<ChatDto | null>(null);
  const [editChatName, setEditChatName] = useState("");
  const [editChatVisibility, setEditChatVisibility] = useState<ChatVisibility>("PRIVATE");
  const [savingChat, setSavingChat] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingProfileAvatar, setUploadingProfileAvatar] = useState(false);
  const [uploadingChatAvatar, setUploadingChatAvatar] = useState(false);
  const profileAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const chatAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const [createName, setCreateName] = useState("");
  const [createVisibility, setCreateVisibility] = useState<ChatVisibility>("PRIVATE");
  const [creating, setCreating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [detailSearch, setDetailSearch] = useState("");
  const [detailResults, setDetailResults] = useState<UserDto[]>([]);
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const [messageSearchResults, setMessageSearchResults] = useState<MessageDto[]>([]);
  const [searchingMessages, setSearchingMessages] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const toastSequenceRef = useRef(0);
  const setError = useCallback((message: string | null) => {
    if (message === null) {
      setToast(null);
      return;
    }
    setToast({ id: ++toastSequenceRef.current, message });
  }, []);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showMobileChat, setShowMobileChat] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const typingActivityTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedChatRef = useRef(selectedChat);
  const userRef = useRef(user);
  const chatUrlLoadRef = useRef(0);
  const previousUrlChatIdRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingAttachmentsRef = useRef(pendingAttachments);

  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    pendingAttachmentsRef.current = pendingAttachments;
  }, [pendingAttachments]);

  const sendChatActivity = useCallback((activity: ChatActivityKind, chatId = selectedChatRef.current?.id) => {
    if (activity !== "typing" && typingActivityTimeoutRef.current) {
      clearTimeout(typingActivityTimeoutRef.current);
      typingActivityTimeoutRef.current = null;
    }
    if (chatId) socketRef.current?.emit("chat:activity", { chatId, activity });
  }, []);

  const updateChatUrl = useCallback((chatId: number | null, replace = false) => {
    const url = new URL(window.location.href);
    if (chatId === null) url.searchParams.delete("chat");
    else url.searchParams.set("chat", String(chatId));

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      const method = replace ? "replaceState" : "pushState";
      window.history[method](window.history.state, "", nextUrl);
    }
    setUrlChatId(chatId);
  }, []);

  const clearSelectedChat = useCallback((replaceUrl = false) => {
    updateChatUrl(null, replaceUrl);
    setSelectedChat(null);
    setMessages([]);
    setChatActivities([]);
    setPendingAttachments([]);
    setShowDetails(false);
    setShowMobileChat(false);
  }, [updateChatUrl]);

  const refreshSidebar = useCallback(async () => {
    const [chatResult, friendResult, requestResult, inviteResult] = await Promise.all([
      apiGetChats(),
      apiGetFriends(),
      apiGetFriendRequests(),
      apiGetChatInvites(),
    ]);
    setChats(chatResult.chats);
    setFriends(friendResult.friends);
    setFriendRequests(requestResult.requests);
    setChatInvites(inviteResult.invites);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void Promise.all([apiWhoami(), refreshSidebar()])
        .then(([currentUser]) => {
          if (active) setUser(currentUser);
        })
        .catch((requestError) => {
          if (requestError instanceof ApiError && requestError.status === 401) {
            const next = `${window.location.pathname}${window.location.search}`;
            router.replace(`/login?next=${encodeURIComponent(next)}`);
          } else if (active) {
            setError("Не удалось загрузить данные. Проверьте подключение к серверу.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [refreshSidebar, router]);

  useEffect(() => {
    const syncChatFromUrl = () => {
      const url = new URL(window.location.href);
      const rawChatId = url.searchParams.get("chat");
      const parsedChatId = rawChatId === null ? null : Number(rawChatId);
      const validChatId = parsedChatId !== null && Number.isSafeInteger(parsedChatId) && parsedChatId > 0
        ? parsedChatId
        : null;

      if (rawChatId !== null && validChatId === null) {
        url.searchParams.delete("chat");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
        setError("Ссылка содержит некорректный идентификатор чата.");
      }

      setUrlChatId(validChatId);
      setUrlChatReady(true);
    };

    syncChatFromUrl();
    window.addEventListener("popstate", syncChatFromUrl);
    return () => window.removeEventListener("popstate", syncChatFromUrl);
  }, []);

  useEffect(() => {
    if (!urlChatReady || loading || !user?.id) return;

    if (urlChatId === null) {
      const hadUrlChat = previousUrlChatIdRef.current !== null;
      previousUrlChatIdRef.current = null;
      if (hadUrlChat) {
        setSelectedChat(null);
        setMessages([]);
        setChatActivities([]);
        setPendingAttachments([]);
        setShowDetails(false);
        setShowMobileChat(false);
      }
      return;
    }

    const targetChatId = urlChatId;
    previousUrlChatIdRef.current = targetChatId;
    if (selectedChatRef.current?.id === targetChatId) return;

    const loadId = ++chatUrlLoadRef.current;
    let active = true;

    async function openLinkedChat() {
      if (urlChatId === null) return;
      try {
        let result: { chat: ChatDto };
        try {
          result = await apiGetChat(targetChatId);
        } catch (requestError) {
          if (!(requestError instanceof ApiError) || requestError.status !== 404) throw requestError;
          try {
            await apiJoinPublicChat(targetChatId);
            await refreshSidebar();
            result = await apiGetChat(targetChatId);
          } catch {
            throw new Error("Не удалось открыть чат. Возможно, он закрытый или вы не состоите в нём.");
          }
        }

        if (!active || loadId !== chatUrlLoadRef.current) return;
        setSelectedChat(result.chat);
        setTab("chats");
        setShowMobileChat(true);
        setShowDetails(false);
        setError(null);
      } catch (requestError) {
        if (!active || loadId !== chatUrlLoadRef.current) return;
        setError(requestError instanceof Error ? requestError.message : "Не удалось открыть чат по ссылке.");
        updateChatUrl(null, true);
      }
    }

    void openLinkedChat();
    return () => {
      active = false;
    };
  }, [urlChatReady, urlChatId, loading, user?.id, refreshSidebar, updateChatUrl]);

  useEffect(() => {
    if (!user?.id) return;
    const currentUserId = user.id;
    const socket = io(SOCKET_URL, { withCredentials: true, transports: ["websocket", "polling"] });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnected(true);
      setUser((current) => current ? { ...current, status: "ONLINE" } : current);
      refreshSidebar().catch(() => undefined);
      const activeChat = selectedChatRef.current;
      if (activeChat) {
        apiGetChat(activeChat.id).then((response) => {
          if (selectedChatRef.current?.id !== activeChat.id) return;
          setSelectedChat(response.chat);
          setChats((current) => current.map((chat) => chat.id === activeChat.id ? response.chat : chat));
          setMessages(response.chat.messages);
        }).catch(() => {
          if (selectedChatRef.current?.id !== activeChat.id) return;
          clearSelectedChat(true);
          refreshSidebar().catch(() => undefined);
          setError("У вас больше нет доступа к этому чату.");
        });
      }
    });
    socket.on("disconnect", () => {
      setConnected(false);
      setChatActivities([]);
      if (typingActivityTimeoutRef.current) {
        clearTimeout(typingActivityTimeoutRef.current);
        typingActivityTimeoutRef.current = null;
      }
    });
    socket.on("session:revoked", () => {
      setConnected(false);
      router.replace("/login?reason=session-revoked");
    });
    socket.on("connect_error", (connectError) => {
      setConnected(false);
      console.warn("Socket.IO connection failed:", connectError.message);
    });
    socket.on("message:new", (message: MessageDto) => {
      setChats((current) => current.map((chat) => chat.id === message.chatId ? { ...chat, messages: [message], updatedAt: message.createdAt } : chat));
      if (selectedChatRef.current?.id === message.chatId) {
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
        if (message.fromId !== currentUserId) {
          socket.emit("chat:read", { chatId: message.chatId });
          const reader = { id: currentUserId, name: userRef.current?.name ?? "" };
          setChats((current) => current.map((chat) => chat.id === message.chatId
            ? { ...chat, messages: chat.messages.map((item) => item.id === message.id && !item.seenBy.some((seen) => seen.id === currentUserId) ? { ...item, seenBy: [...item.seenBy, reader] } : item) }
            : chat));
        }
      }
    });
    socket.on("message:updated", (message: MessageDto) => {
      setMessages((current) => current.map((item) => item.id === message.id ? message : item));
      setMessageSearchResults((current) => current.map((item) => item.id === message.id ? message : item));
      setChats((current) => current.map((chat) => ({
        ...chat,
        messages: chat.messages.map((item) => item.id === message.id ? message : item),
      })));
    });
    socket.on("message:deleted", (payload: { id: number; chatId: number }) => {
      setMessages((current) => current.filter((item) => item.id !== payload.id));
      setMessageSearchResults((current) => current.filter((item) => item.id !== payload.id));
      refreshSidebar().catch(() => undefined);
    });
    socket.on("message:reactions", (payload: SocketMessageReactions) => {
      if (selectedChatRef.current?.id !== payload.chatId) return;
      const updateReactions = (message: MessageDto) => message.id === payload.messageId
        ? { ...message, reactions: payload.reactions }
        : message;
      setMessages((current) => current.map(updateReactions));
      setMessageSearchResults((current) => current.map(updateReactions));
    });
    socket.on("presence:changed", (payload: { userId: number; status: UserDto["status"] }) => {
      if (payload.userId === currentUserId) setUser((current) => current ? { ...current, status: payload.status } : current);
      setFriends((current) => current.map((friend) => friend.id === payload.userId ? { ...friend, status: payload.status } : friend));
      setFriendSearchResults((current) => current.map((item) => item.id === payload.userId ? { ...item, status: payload.status } : item));
      setChats((current) => current.map((chat) => ({
        ...chat,
        members: chat.members.map((member) => member.userId === payload.userId ? { ...member, user: { ...member.user, status: payload.status } } : member),
      })));
    });
    socket.on("chat:activity", (payload: SocketChatActivity) => {
      if (selectedChatRef.current?.id !== payload.chatId || payload.userId === currentUserId) return;
      setChatActivities((current) => {
        const remaining = current.filter((item) => item.userId !== payload.userId);
        if (payload.activity === "idle") return remaining;
        const userName = payload.userName ?? selectedChatRef.current?.members.find((member) => member.userId === payload.userId)?.user.name ?? `Пользователь ${payload.userId}`;
        return [...remaining, { userId: payload.userId, userName, activity: payload.activity }];
      });
    });
    socket.on("chat:read", (payload: SocketChatRead) => {
      if (selectedChatRef.current?.id !== payload.chatId) return;
      const readIds = new Set(payload.messageIds);
      const updateSeen = (message: MessageDto) => readIds.has(message.id) && !message.seenBy.some((reader) => reader.id === payload.userId)
        ? { ...message, seenBy: [...message.seenBy, payload.reader] }
        : message;
      setMessages((current) => current.map(updateSeen));
      setMessageSearchResults((current) => current.map(updateSeen));
    });
    const refreshChat = (chatId: number) => {
      if (selectedChatRef.current?.id === chatId) {
        apiGetChat(chatId).then((result) => {
          if (selectedChatRef.current?.id !== chatId) return;
          setSelectedChat(result.chat);
          setChats((current) => current.map((chat) => chat.id === chatId ? result.chat : chat));
          setMessages((current) => {
            const latest = result.chat.messages;
            const latestIds = new Set(latest.map((item) => item.id));
            const retained = current.filter((item) => !latestIds.has(item.id));
            return [...retained, ...latest].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          });
        }).catch(() => undefined);
      }
    };
    socket.on("chat:member-added", (payload: { chatId: number }) => refreshChat(payload.chatId));
    socket.on("chat:member-removed", (payload: { chatId: number }) => refreshChat(payload.chatId));
    socket.on("sidebar:refresh", () => refreshSidebar().catch(() => undefined));
    socket.on("user:updated", (updatedUser: UserDto) => {
      setUser((current) => current?.id === updatedUser.id ? updatedUser : current);
      setFriends((current) => current.map((friend) => friend.id === updatedUser.id ? { ...friend, name: updatedUser.name, email: updatedUser.email, avatarId: updatedUser.avatarId, avatar: updatedUser.avatar } : friend));
      setFriendSearchResults((current) => current.map((person) => person.id === updatedUser.id ? updatedUser : person));
      setFriendRequests((current) => current.map((request) => ({
        ...request,
        sender: request.sender.id === updatedUser.id ? { ...request.sender, name: updatedUser.name, email: updatedUser.email, avatarId: updatedUser.avatarId, avatar: updatedUser.avatar } : request.sender,
        receiver: request.receiver.id === updatedUser.id ? { ...request.receiver, name: updatedUser.name, email: updatedUser.email, avatarId: updatedUser.avatarId, avatar: updatedUser.avatar } : request.receiver,
      })));
      const mergeUpdatedUser = <T extends Pick<UserDto, "id" | "name" | "avatarId" | "avatar">,>(existing: T) => ({
        ...existing,
        name: updatedUser.name,
        avatarId: updatedUser.avatarId,
        avatar: updatedUser.avatar,
      });
      setChats((current) => current.map((chat) => ({
        ...chat,
        members: chat.members.map((member) => member.userId === updatedUser.id ? { ...member, user: mergeUpdatedUser(member.user) } : member),
      })));
      setSelectedChat((current) => current ? ({
        ...current,
        members: current.members.map((member) => member.userId === updatedUser.id ? { ...member, user: mergeUpdatedUser(member.user) } : member),
      }) : current);
      setMessages((current) => current.map((message) => message.fromId === updatedUser.id
        ? { ...message, from: { ...message.from, name: updatedUser.name, avatarId: updatedUser.avatarId, avatar: updatedUser.avatar } }
        : message));
      setDetailResults((current) => current.map((person) => person.id === updatedUser.id ? updatedUser : person));
    });
    socket.on("chat:updated", (payload: { chatId: number }) => {
      if (selectedChatRef.current?.id === payload.chatId) {
        apiGetChat(payload.chatId).then((result) => {
          if (selectedChatRef.current?.id !== payload.chatId) return;
          setSelectedChat(result.chat);
          setChats((current) => current.map((chat) => chat.id === payload.chatId ? result.chat : chat));
        }).catch(() => undefined);
        if (selectedChatRef.current.creatorId === user.id && selectedChatRef.current.visibility === "REQUEST") {
          apiGetChatJoinRequests(payload.chatId).then((result) => setJoinRequests(result.requests)).catch(() => undefined);
        }
      }
    });
    socket.on("chat:kicked", (payload: { chatId: number }) => {
      setChats((current) => current.filter((chat) => chat.id !== payload.chatId));
      if (selectedChatRef.current?.id === payload.chatId) {
        clearSelectedChat(true);
        setPendingAttachments([]);
        setError("Вас удалили из чата.");
      }
    });
    socket.on("chat:left", (payload: { chatId: number }) => {
      setChats((current) => current.filter((chat) => chat.id !== payload.chatId));
      if (selectedChatRef.current?.id === payload.chatId) {
        clearSelectedChat(true);
        setPendingAttachments([]);
      }
    });

    let lastPresenceActivityAt = 0;
    const reportPresenceActivity = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastPresenceActivityAt < 15_000) return;
      lastPresenceActivityAt = now;
      socket.emit("presence:activity");
    };
    const activityEvents: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart", "wheel", "mousemove"];
    activityEvents.forEach((eventName) => window.addEventListener(eventName, reportPresenceActivity, { passive: true }));
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") reportPresenceActivity();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    socket.on("connect", reportPresenceActivity);

    return () => {
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, reportPresenceActivity));
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      socket.off("connect", reportPresenceActivity);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.id, refreshSidebar, router, clearSelectedChat]);

  useEffect(() => {
    const chatId = selectedChat?.id;
    if (!chatId) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoadingMessages(true);
      setUnreadAnchorId(null);
      setChatActivities([]);
      setPendingAttachments([]);
      apiGetMessages(chatId)
        .then((result) => {
          if (!active) return;
          setMessages(result.messages);
          const currentUser = userRef.current;
          if (!currentUser) return;
          const isUnread = (message: MessageDto) => message.fromId !== currentUser.id && !message.seenBy.some((reader) => reader.id === currentUser.id);
          const firstUnread = result.messages.find(isUnread);
          setUnreadAnchorId(firstUnread?.id ?? null);
          if (!firstUnread) return;
          const unreadIds = new Set(result.messages.filter(isUnread).map((message) => message.id));
          const reader = { id: currentUser.id, name: currentUser.name };
          setChats((current) => current.map((chat) => chat.id === chatId
            ? {
              ...chat,
              messages: chat.messages.map((message) => unreadIds.has(message.id) && !message.seenBy.some((seen) => seen.id === currentUser.id)
                ? { ...message, seenBy: [...message.seenBy, reader] }
                : message),
            }
            : chat));
        })
        .catch((requestError) => {
          if (active) setError(requestError instanceof Error ? requestError.message : "Не удалось загрузить сообщения");
        })
        .finally(() => {
          if (active) setLoadingMessages(false);
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      if (typingActivityTimeoutRef.current) {
        clearTimeout(typingActivityTimeoutRef.current);
        typingActivityTimeoutRef.current = null;
      }
      sendChatActivity("idle", chatId);
      const orphanedAttachments = pendingAttachmentsRef.current;
      pendingAttachmentsRef.current = [];
      if (orphanedAttachments.length) {
        Promise.all(orphanedAttachments.map((attachment) => apiDeleteAttachment(attachment.id).catch(() => undefined)));
      }
    };
  }, [selectedChat?.id, sendChatActivity]);

  const lastMessageId = messages.length ? messages[messages.length - 1].id : null;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, lastMessageId]);

  useEffect(() => {
    if (unreadAnchorId === null) return;
    const target = scrollRef.current?.querySelector<HTMLElement>('[data-unread-divider="true"]');
    target?.scrollIntoView({ block: "center" });
  }, [unreadAnchorId]);

  useEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 144)}px`;
  }, [messageText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMessageQuery("");
      setMessageSearchResults([]);
      setShowMessageSearch(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedChat?.id]);

  useEffect(() => {
    const chatId = selectedChat?.id;
    const query = messageQuery.trim();
    if (!chatId || query.length < 2) {
      const timer = setTimeout(() => {
        setMessageSearchResults([]);
        setSearchingMessages(false);
      }, 0);
      return () => clearTimeout(timer);
    }
    let active = true;
    const timeout = setTimeout(() => {
      setSearchingMessages(true);
      apiSearchMessages(chatId, query)
        .then((result) => { if (active) setMessageSearchResults(result.messages); })
        .catch(() => { if (active) setMessageSearchResults([]); })
        .finally(() => { if (active) setSearchingMessages(false); });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [messageQuery, selectedChat?.id]);

  useEffect(() => {
    const query = friendSearch.trim();
    if (tab !== "friends" || query.length < 2) {
      const timer = setTimeout(() => setFriendSearchResults([]), 0);
      return () => clearTimeout(timer);
    }
    let active = true;
    const timeout = setTimeout(() => {
      apiSearchUsers(query)
        .then((result) => { if (active) setFriendSearchResults(result.users); })
        .catch(() => { if (active) setFriendSearchResults([]); });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [friendSearch, tab]);

  useEffect(() => {
    if (tab !== "discover") return;
    const timeout = setTimeout(() => {
      apiDiscoverChats(discoverQuery).then((result) => setDiscoverChats(result.chats)).catch(() => setDiscoverChats([]));
    }, 150);
    return () => clearTimeout(timeout);
  }, [tab, discoverQuery]);

  useEffect(() => {
    if (!detailSearch.trim()) {
      const timer = setTimeout(() => setDetailResults([]), 0);
      return () => clearTimeout(timer);
    }
    const timeout = setTimeout(() => {
      apiSearchUsers(detailSearch).then((result) => setDetailResults(result.users)).catch(() => setDetailResults([]));
    }, 250);
    return () => clearTimeout(timeout);
  }, [detailSearch]);

  useEffect(() => {
    if (!selectedChat || selectedChat.kind !== "GROUP" || selectedChat.visibility !== "REQUEST" || selectedChat.creatorId !== user?.id || !showDetails) {
      const timer = setTimeout(() => setJoinRequests([]), 0);
      return () => clearTimeout(timer);
    }
    let active = true;
    apiGetChatJoinRequests(selectedChat.id)
      .then((result) => { if (active) setJoinRequests(result.requests); })
      .catch(() => { if (active) setJoinRequests([]); });
    return () => { active = false; };
  }, [selectedChat?.id, selectedChat?.visibility, selectedChat?.creatorId, showDetails, user?.id]);

  const pendingIncoming = useMemo(() => friendRequests.filter((request) => request.receiver.id === user?.id), [friendRequests, user?.id]);
  const activityTexts = chatActivities.map((item) => `${item.userName} ${activityLabels[item.activity]}`);

  async function selectChat(chat: ChatDto) {
    updateChatUrl(chat.id);
    setSelectedChat(chat);
    setShowMobileChat(true);
    setError(null);
    setShowDetails(false);
  }


  async function sendMessage(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (!selectedChat || (!messageText.trim() && !pendingAttachments.length)) return;
    const text = messageText.trim();
    const attachmentIds = pendingAttachments.map((attachment) => attachment.id);
    setMessageText("");
    sendChatActivity("idle", selectedChat.id);
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("message:send", { chatId: selectedChat.id, text, attachments: attachmentIds }, (result: { success: boolean; error?: string; message?: MessageDto }) => {
        if (!result.success) {
          setMessageText(text);
          setError(result.error ?? "Не удалось отправить сообщение");
        } else {
          if (result.message) {
            setMessages((current) => current.some((item) => item.id === result.message!.id) ? current : [...current, result.message!]);
            setChats((current) => current.map((chat) => chat.id === selectedChat.id
              ? { ...chat, messages: [result.message!], updatedAt: result.message!.createdAt }
              : chat));
          }
          setPendingAttachments([]);
        }
      });
    } else {
      try {
        const response = await fetch(`/api/chats/${selectedChat.id}/messages`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, attachments: attachmentIds }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Не удалось отправить сообщение");
        setMessages((current) => current.some((item) => item.id === body.message.id) ? current : [...current, body.message]);
        setChats((current) => current.map((chat) => chat.id === selectedChat.id ? { ...chat, messages: [body.message] } : chat));
        setPendingAttachments([]);
      } catch (requestError) {
        setMessageText(text);
        setError(requestError instanceof Error ? requestError.message : "Не удалось отправить сообщение");
      }
    }
  }

  async function saveMessage(messageId: number, text: string, attachments: number[]) {
    if (!selectedChat) return false;
    try {
      const result = await apiUpdateMessage(selectedChat.id, messageId, text, attachments);
      setMessages((current) => current.map((message) => message.id === messageId ? result.message : message));
      setMessageSearchResults((current) => current.map((message) => message.id === messageId ? result.message : message));
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось изменить сообщение");
      return false;
    }
  }

  async function removeMessage(messageId: number) {
    if (!selectedChat || !window.confirm("Удалить это сообщение?")) return;
    try {
      await apiDeleteMessage(selectedChat.id, messageId);
      setMessages((current) => current.filter((message) => message.id !== messageId));
      setMessageSearchResults((current) => current.filter((message) => message.id !== messageId));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить сообщение");
    }
  }

  async function toggleReaction(messageId: number, emoji: string) {
    if (!selectedChat) return;
    try {
      const result = await apiToggleMessageReaction(selectedChat.id, messageId, emoji);
      const updateReactions = (message: MessageDto) => message.id === messageId
        ? { ...message, reactions: result.reactions }
        : message;
      setMessages((current) => current.map(updateReactions));
      setMessageSearchResults((current) => current.map(updateReactions));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось добавить реакцию");
    }
  }

  function handleTyping(value: string) {
    setMessageText(value);
    sendChatActivity(value.trim() ? "typing" : "idle");
    if (typingActivityTimeoutRef.current) clearTimeout(typingActivityTimeoutRef.current);
    if (value.trim()) {
      typingActivityTimeoutRef.current = setTimeout(() => {
        typingActivityTimeoutRef.current = null;
        sendChatActivity("idle");
      }, 2500);
    }
  }

  function openAttachmentPicker() {
    sendChatActivity("choosing_attachment");
    const handleFocus = () => window.setTimeout(() => sendChatActivity("idle"), 250);
    window.addEventListener("focus", handleFocus, { once: true });
    fileInputRef.current?.click();
  }

  async function uploadFiles(files: File[] | FileList) {
    if (!selectedChat || uploadingFiles) return;
    const pickedFiles = Array.from(files).filter((file) => file.size > 0);
    const availableSlots = Math.max(0, 10 - pendingAttachments.length);
    if (!pickedFiles.length) return;
    if (!availableSlots) {
      setError("В одном сообщении можно прикрепить не более 10 файлов");
      return;
    }
    if (pickedFiles.length > availableSlots) setError(`Можно добавить ещё ${availableSlots} файлов`);
    setUploadingFiles(true);
    sendChatActivity("choosing_attachment");
    try {
      for (const file of pickedFiles.slice(0, availableSlots)) {
        const result = await apiUploadAttachment(selectedChat.id, file);
        if (selectedChatRef.current?.id !== selectedChat.id) {
          await apiDeleteAttachment(result.attachment.id).catch(() => undefined);
          return;
        }
        setPendingAttachments((current) => [...current, result.attachment]);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Не удалось загрузить файл");
    } finally {
      setUploadingFiles(false);
      sendChatActivity("idle");
    }
  }

  async function removePendingAttachment(attachmentId: number) {
    try {
      await apiDeleteAttachment(attachmentId);
      setPendingAttachments((current) => current.filter((attachment) => attachment.id !== attachmentId));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Не удалось удалить вложение");
    }
  }

  function handleClipboardPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.items)
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));
    if (files.length) {
      event.preventDefault();
      void uploadFiles(files);
    }
  }

  function insertEmoji(emoji: string) {
    const field = textareaRef.current;
    const start = field?.selectionStart ?? messageText.length;
    const end = field?.selectionEnd ?? messageText.length;
    const next = `${messageText.slice(0, start)}${emoji}${messageText.slice(end)}`;
    setMessageText(next);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  async function createNewChat(event: FormEvent) {
    event.preventDefault();
    if (!createName.trim()) return;
    setCreating(true);
    try {
      const response = await apiCreateChat({ name: createName.trim(), visibility: createVisibility });
      setShowCreate(false);
      setCreateName("");
      await refreshSidebar();
      setTab("chats");
      await selectChat(response.chat);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось создать чат");
    } finally {
      setCreating(false);
    }
  }

  async function openDirectChat(friendId: number) {
    try {
      const response = await apiCreateDirectChat(friendId);
      await refreshSidebar();
      setTab("chats");
      await selectChat(response.chat);
      setShowMobileChat(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось открыть диалог");
    }
  }

  async function leaveChat(chat: ChatDto) {
    if (!window.confirm(`Покинуть чат «${getChatTitle(chat, user?.id ?? 0)}»?`)) return;
    try {
      await apiRemoveChatMember(chat.id, user!.id);
      if (selectedChat?.id === chat.id) {
        clearSelectedChat(true);
      }
      await refreshSidebar();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось покинуть чат");
    }
  }

  async function deleteChat(chat: ChatDto) {
    if (!window.confirm(`Удалить чат «${getChatTitle(chat, user?.id ?? 0)}»? Это действие нельзя отменить.`)) return;
    try {
      await apiDeleteChat(chat.id);
      if (selectedChat?.id === chat.id) {
        clearSelectedChat(true);
      }
      await refreshSidebar();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить чат");
    }
  }

  function openChatSettings(chat: ChatDto) {
    setEditingChat(chat);
    setEditChatName(chat.name || "");
    setEditChatVisibility(chat.visibility);
  }

  async function saveChatSettings(event: FormEvent) {
    event.preventDefault();
    if (!editingChat || !editChatName.trim()) return;
    setSavingChat(true);
    try {
      const response = await apiUpdateChat(editingChat.id, {
        name: editChatName.trim(),
        visibility: editChatVisibility,
      });
      setChats((current) => current.map((chat) => chat.id === editingChat.id
        ? { ...chat, name: response.chat.name, visibility: response.chat.visibility, inviteCode: response.chat.inviteCode }
        : chat));
      setSelectedChat((current) => current?.id === editingChat.id
        ? { ...current, name: response.chat.name, visibility: response.chat.visibility, inviteCode: response.chat.inviteCode }
        : current);
      setEditingChat(null);
      await refreshSidebar();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось обновить чат");
    } finally {
      setSavingChat(false);
    }
  }

  async function deleteSelectedChat() {
    if (!selectedChat) return;
    try {
      await apiDeleteChat(selectedChat.id);
      clearSelectedChat(true);
      await refreshSidebar();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить чат");
    }
  }

  async function sendFriendRequest(userId: number) {
    try {
      await apiSendFriendRequest(userId);
      await refreshSidebar();
      const result = await apiSearchUsers(friendSearch.trim());
      setFriendSearchResults(result.users);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось отправить заявку");
    }
  }

  async function removeFriend(friendId: number) {
    const friend = friends.find((item) => item.id === friendId);
    if (!window.confirm(`Удалить ${friend?.name ?? "пользователя"} из друзей?`)) return;
    try {
      await apiRemoveFriend(friendId);
      await refreshSidebar();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить пользователя из друзей");
    }
  }

  async function respondFriendRequest(requestId: number, action: "accept" | "decline") {
    await apiRespondFriendRequest(requestId, action);
    await refreshSidebar();
  }

  async function respondChatInvite(inviteId: number, action: "accept" | "decline") {
    const result = await apiRespondChatInvite(inviteId, action);
    await refreshSidebar();
    if (result.requested) setError("Вы подтвердили приглашение. Заявка на вступление отправлена создателю чата.");
  }

  async function joinDiscoveredChat(chatId: number) {
    try {
      const result = await apiJoinPublicChat(chatId);
      await refreshSidebar();
      if (!result.joined) {
        setError("Заявка отправлена создателю чата. Он сможет принять или отклонить её.");
        const discovered = await apiDiscoverChats(discoverQuery);
        setDiscoverChats(discovered.chats);
        return;
      }
      const chat = await apiGetChat(chatId);
      setTab("chats");
      await selectChat(chat.chat);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось отправить заявку");
    }
  }

  async function respondJoinRequest(requestId: number, action: "accept" | "decline") {
    if (!selectedChat) return;
    try {
      await apiRespondChatJoinRequest(selectedChat.id, requestId, action);
      const result = await apiGetChatJoinRequests(selectedChat.id);
      setJoinRequests(result.requests);
      if (action === "accept") {
        const updated = await apiGetChat(selectedChat.id);
        setSelectedChat(updated.chat);
        setChats((current) => current.map((chat) => chat.id === updated.chat.id ? updated.chat : chat));
      }
      await refreshSidebar();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось обработать заявку");
    }
  }

  async function addFriendToChat(targetId: number) {
    if (!selectedChat) return;
    try {
      const result = await apiInviteToChat(selectedChat.id, targetId);
      setDetailSearch("");
      setDetailResults([]);
      await refreshSidebar();
      const updated = await apiGetChat(selectedChat.id);
      setSelectedChat(updated.chat);
      setShowDetails(false);
      setError(result.added ? null : selectedChat.visibility === "REQUEST"
        ? "Приглашение отправлено. После его принятия пользователю потребуется одобрение создателя чата."
        : "Приглашение отправлено пользователю.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось пригласить пользователя");
    }
  }

  async function removeMember(userId: number) {
    if (!selectedChat) return;
    try {
      await apiRemoveChatMember(selectedChat.id, userId);
      if (userId === user?.id) {
          clearSelectedChat(true);
        await refreshSidebar();
        return;
      }
      const updated = await apiGetChat(selectedChat.id);
      setSelectedChat(updated.chat);
      setChats((current) => current.map((chat) => chat.id === updated.chat.id ? updated.chat : chat));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить участника");
    }
  }

  async function saveProfileSettings(event: FormEvent) {
    event.preventDefault();
    if (!profileName.trim()) return;
    setSavingProfile(true);
    try {
      const response = await apiUpdateProfile({ name: profileName.trim() });
      setUser(response.user);
      setShowProfileSettings(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось обновить профиль");
    } finally {
      setSavingProfile(false);
    }
  }

  async function uploadProfileAvatar(file: File) {
    if (!["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Выберите изображение PNG, JPEG, WebP, GIF или AVIF размером до 10 МБ.");
      return;
    }
    setUploadingProfileAvatar(true);
    let uploadedId: number | null = null;
    try {
      const upload = await apiUploadAvatar(file, "user_avatar");
      uploadedId = upload.attachment.id;
      const response = await apiUpdateProfile({ avatarAttachmentId: uploadedId });
      setUser(response.user);
    } catch (requestError) {
      if (uploadedId !== null) await apiDeleteAttachment(uploadedId).catch(() => undefined);
      setError(requestError instanceof Error ? requestError.message : "Не удалось установить аватар");
    } finally {
      setUploadingProfileAvatar(false);
    }
  }

  async function removeProfileAvatar() {
    setUploadingProfileAvatar(true);
    try {
      const response = await apiUpdateProfile({ avatarAttachmentId: null });
      setUser(response.user);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить аватар");
    } finally {
      setUploadingProfileAvatar(false);
    }
  }

  async function uploadChatAvatar(file: File) {
    if (!user || !selectedChat || selectedChat.kind !== "GROUP" || selectedChat.creatorId !== user.id) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Выберите изображение PNG, JPEG, WebP, GIF или AVIF размером до 10 МБ.");
      return;
    }
    setUploadingChatAvatar(true);
    let uploadedId: number | null = null;
    try {
      const chatId = selectedChat.id;
      const upload = await apiUploadAvatar(file, "chat_avatar", chatId);
      uploadedId = upload.attachment.id;
      const response = await apiUpdateChat(chatId, { iconAttachmentId: uploadedId });
      if (selectedChatRef.current?.id === chatId) setSelectedChat(response.chat);
      setChats((current) => current.map((chat) => chat.id === chatId ? response.chat : chat));
    } catch (requestError) {
      if (uploadedId !== null) await apiDeleteAttachment(uploadedId).catch(() => undefined);
      setError(requestError instanceof Error ? requestError.message : "Не удалось установить аватар чата");
    } finally {
      setUploadingChatAvatar(false);
    }
  }

  async function removeChatAvatar() {
    if (!user || !selectedChat || selectedChat.creatorId !== user.id) return;
    setUploadingChatAvatar(true);
    try {
      const chatId = selectedChat.id;
      const response = await apiUpdateChat(chatId, { iconAttachmentId: null });
      if (selectedChatRef.current?.id === chatId) setSelectedChat(response.chat);
      setChats((current) => current.map((chat) => chat.id === chatId ? response.chat : chat));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось удалить аватар чата");
    } finally {
      setUploadingChatAvatar(false);
    }
  }

  async function signOut() {
    setLoggingOut(true);
    await apiLogout();
    router.replace("/");
  }

  async function shareInviteLink(chat: ChatDto = selectedChat!) {
    if (!chat?.inviteCode || chat.kind !== "GROUP") return;
    // Build the canonical external URL without any local development/host port.
    const publicOrigin = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
      ? window.location.origin
      : `${window.location.protocol}//${window.location.hostname}`;
    const url = `${publicOrigin}/join/${chat.inviteCode}`;
    const title = getChatTitle(chat, user?.id ?? 0);
    try {
      if (navigator.share) {
        await navigator.share({ title: `Приглашение в чат «${title}»`, text: `Присоединяйтесь к чату «${title}»`, url });
      } else {
        await navigator.clipboard.writeText(url);
        setError("Ссылка-приглашение скопирована. Отправьте её участникам.");
      }
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        setError("Ссылка-приглашение скопирована. Отправьте её участникам.");
      } catch {
        setError("Не удалось поделиться приглашением.");
      }
    }
  }

  async function openProfileSettings() {
    if (!user) return;
    setProfileName(user.name);
    setShowProfileSettings(true);
  }

  if (loading) {
    return <main className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">Загружаем мессенджер…</main>;
  }

  if (!user) return null;

  const selectedPartner = selectedChat?.kind === "DIRECT" ? selectedChat.members.find((member) => member.userId !== user.id)?.user ?? null : null;
  const selectedVisibilityLabel = selectedChat?.visibility === "PUBLIC" ? "Открытый чат" : selectedChat?.visibility === "REQUEST" ? "Вступление по заявке" : "Закрытый чат";

  return (
    <main className="flex h-svh min-h-[620px] flex-col overflow-hidden bg-background">
      <MessengerHeader
        user={user}
        connected={connected}
        loggingOut={loggingOut}
        onOpenProfile={openProfileSettings}
        onSignOut={signOut}
        onOpenAdmin={() => router.push("/admin")}
      />

      {toast && <Toast
        key={toast.id}
        message={toast.message}
        variant={/заявка.*отправлен|приглашение.*скопирован|приглашение.*отправлен/i.test(toast.message) ? "success" : "error"}
        duration={/заявка.*отправлен|приглашение.*скопирован|приглашение.*отправлен/i.test(toast.message) ? 4_200 : 6_500}
        onDismiss={() => setToast(null)}
      />}

      <div className="flex min-h-0 flex-1">
        <MessengerSidebar
          user={user}
          chats={chats}
          friends={friends}
          friendRequests={friendRequests}
          friendSearch={friendSearch}
          friendSearchResults={friendSearchResults}
          discoverQuery={discoverQuery}
          discoverChats={discoverChats}
          pendingIncoming={pendingIncoming}
          chatInvites={chatInvites}
          tab={tab}
          selectedChatId={selectedChat?.id ?? null}
          showMobileChat={showMobileChat}
          onTabChange={setTab}
          onFriendSearchChange={setFriendSearch}
          onDiscoverQueryChange={setDiscoverQuery}
          onCreateChat={() => setShowCreate(true)}
          onSelectChat={selectChat}
          onOpenChatSettings={openChatSettings}
          onLeaveChat={leaveChat}
          onDeleteChat={deleteChat}
          onShareInviteLink={(chat) => void shareInviteLink(chat)}
          onSendFriendRequest={sendFriendRequest}
          onOpenDirectChat={openDirectChat}
          onRemoveFriend={removeFriend}
          onJoinDiscoveredChat={joinDiscoveredChat}
          onRespondFriendRequest={respondFriendRequest}
          onRespondChatInvite={respondChatInvite}
        />

        <section
          className={`${showMobileChat ? "flex" : "hidden md:flex"} relative min-w-0 flex-1 flex-col bg-background`}
          onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); setDraggingFiles(true); } }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingFiles(false); }}
          onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); void uploadFiles(event.dataTransfer.files); }}
        >
          {draggingFiles && selectedChat && <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/90 text-sm font-medium text-primary">Перетащите файлы сюда</div>}
          {selectedChat ? <>
            <div className="flex h-[68px] shrink-0 items-center justify-between gap-2 border-b bg-card/60 px-3 backdrop-blur sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <Button className="md:hidden" size="icon" variant="ghost" onClick={() => clearSelectedChat(true)} aria-label="Назад"><ArrowLeft className="size-4" /></Button>
                <AvatarImage attachment={selectedChat.kind === "DIRECT" ? selectedPartner?.avatar ?? null : selectedChat.icon} label={getChatTitle(selectedChat, user.id)} sizeClassName="size-10" />
                <div className="min-w-0">
                  <h2 className="truncate font-semibold leading-5">{getChatTitle(selectedChat, user.id)}</h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {selectedChat.kind === "DIRECT" ? <>
                      <span className={`size-1.5 rounded-full ${selectedPartner?.status === "ONLINE" ? "bg-emerald-500" : selectedPartner?.status === "AWAY" ? "bg-amber-400" : "bg-zinc-400"}`} />
                      {selectedPartner?.status === "ONLINE" ? "В сети" : selectedPartner?.status === "AWAY" ? "Отошёл" : "Не в сети"}
                    </> : `${selectedChat.memberCount ?? selectedChat.members.length} участников · ${selectedVisibilityLabel}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" aria-label="Поиск по сообщениям" onClick={() => setShowMessageSearch((value) => !value)}><Search className="size-4" /></Button>
                {selectedChat.kind === "GROUP" && <Button variant="ghost" size="icon" aria-label="Поделиться приглашением" onClick={() => void shareInviteLink()}><Share2 className="size-4" /></Button>}
                <Button variant={showDetails ? "secondary" : "ghost"} size="icon" aria-label="Информация о чате" onClick={() => setShowDetails((value) => !value)}><PanelRight className="size-4" /></Button>
              </div>
            </div>
            {showMessageSearch && <div className="shrink-0 border-b bg-muted/20 px-3 py-3 sm:px-6"><div className="mx-auto flex max-w-3xl items-center gap-2"><Input autoFocus value={messageQuery} onChange={(event) => setMessageQuery(event.target.value)} placeholder="Поиск по сообщениям этого чата" /><Button size="icon" variant="ghost" onClick={() => { setShowMessageSearch(false); setMessageQuery(""); setMessageSearchResults([]); }} aria-label="Закрыть поиск"><X className="size-4" /></Button></div>{messageQuery.trim().length >= 2 && <div className="mx-auto mt-2 max-h-44 max-w-3xl overflow-y-auto rounded-lg border bg-background">{searchingMessages ? <p className="p-3 text-xs text-muted-foreground">Ищем сообщения…</p> : messageSearchResults.length ? messageSearchResults.map((item) => <button key={item.id} type="button" className="block w-full border-b px-3 py-2 text-left last:border-0 hover:bg-muted" onClick={() => setMessages((current) => [...current.filter((message) => message.id !== item.id), item].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()))}><span className="text-[11px] font-medium">{item.from.name} · {formatTime(item.createdAt)}</span>{item.text && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.text}</span>}{item.attachments.length > 0 && <span className="mt-0.5 block truncate text-xs text-primary/80">{item.attachments.map((attachment) => attachment.fileName).join(" · ")}</span>}</button>) : <p className="p-3 text-xs text-muted-foreground">Совпадений не найдено</p>}</div>}</div>}
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-b from-muted/25 via-background to-background px-3 py-5 sm:px-8">
              <div className="mx-auto flex max-w-3xl flex-col gap-3">
                {loadingMessages ? <p className="py-10 text-center text-sm text-muted-foreground">Загружаем сообщения…</p> : messages.length ? messages.map((message, index) => {
                  const previous = messages[index - 1];
                  const showDayDivider = !previous || !isSameDay(previous.createdAt, message.createdAt);
                  const showUnreadDivider = message.id === unreadAnchorId;
                  return <Fragment key={message.id}>
                    {showDayDivider && <div className="flex items-center justify-center py-1"><span className="rounded-full border bg-card/80 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur">{formatDayLabel(message.createdAt)}</span></div>}
                    {showUnreadDivider && <div data-unread-divider="true" className="flex items-center gap-2 py-1"><span className="h-px flex-1 bg-primary/30" /><span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-medium text-primary">Непрочитанные сообщения</span><span className="h-px flex-1 bg-primary/30" /></div>}
                    <MessageBubble
                      message={message}
                      own={message.fromId === user.id}
                      currentUserId={user.id}
                      chatId={selectedChat.id}
                      onSave={saveMessage}
                      onDelete={removeMessage}
                      onReact={toggleReaction}
                      onActivity={(activity) => sendChatActivity(activity, selectedChat.id)}
                      onError={setError}
                    />
                  </Fragment>;
                }) : <div className="my-auto flex min-h-64 flex-col items-center justify-center text-center"><div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-muted"><MessageCircle className="size-6 text-muted-foreground" /></div><h3 className="font-medium">Начните разговор</h3><p className="mt-1 max-w-xs text-sm text-muted-foreground">Напишите первое сообщение — оно появится у всех участников чата.</p></div>}
                {activityTexts.length > 0 && <p className="pl-2 text-xs text-muted-foreground">{activityTexts.join(" · ")}…</p>}
              </div>
            </div>
            <form onSubmit={sendMessage} className="relative border-t bg-card/80 px-3 py-3 backdrop-blur sm:px-6 sm:py-4">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept="image/*,video/*,audio/*,.pdf,.txt,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                onChange={(event) => { sendChatActivity("idle"); if (event.target.files) void uploadFiles(event.target.files); event.target.value = ""; }}
              />
              {pendingAttachments.length > 0 && <div className="mx-auto mb-2 flex max-w-3xl flex-wrap gap-2">
                {pendingAttachments.map((attachment) => <div key={attachment.id} className="flex max-w-full items-center gap-2 rounded-lg border bg-card px-2 py-1.5 text-xs">
                  <span className="max-w-48 truncate">{attachment.fileName}</span>
                  <span className="text-muted-foreground">{formatFileSize(attachment.fileSize)}</span>
                  <button type="button" aria-label="Убрать вложение" className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => void removePendingAttachment(attachment.id)}><X className="size-3.5" /></button>
                </div>)}
              </div>}
              <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-[1.35rem] border bg-background p-2 shadow-sm transition-shadow focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
                <Button type="button" size="icon" variant="ghost" aria-label="Прикрепить файл" onClick={() => openAttachmentPicker()} disabled={uploadingFiles}><Paperclip className="size-5" /></Button>
                <EmojiPicker
                  align="start"
                  onSelect={insertEmoji}
                  onOpenChange={(open) => sendChatActivity(open ? "choosing_emoji" : "idle")}
                  buttonClassName="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  iconClassName="size-5"
                />
                <textarea ref={textareaRef} className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-6 outline-none placeholder:text-muted-foreground" value={messageText} onChange={(event) => handleTyping(event.target.value)} onPaste={handleClipboardPaste} onBlur={() => { if (selectedChat) sendChatActivity("idle", selectedChat.id); }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(event); } }} placeholder="Напишите сообщение…" rows={1} />
                <Button type="submit" size="icon" disabled={uploadingFiles || (!messageText.trim() && !pendingAttachments.length)} aria-label="Отправить">{uploadingFiles ? <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <Send className="size-4" />}</Button>
              </div>
              <p className="mx-auto mt-2 max-w-3xl text-[10px] text-muted-foreground">Enter — отправить · Shift + Enter — новая строка · файлы можно вставить или перетащить в чат · до 50 МБ на файл</p>
            </form>
          </> : <div className="flex flex-1 flex-col items-center justify-center px-6 text-center"><div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 ring-1 ring-primary/10"><MessageCircle className="size-7 text-primary" /></div><h2 className="text-lg font-semibold">Выберите чат</h2><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Выберите диалог слева или создайте новый, чтобы начать общение.</p><Button className="mt-5" onClick={() => setShowCreate(true)}><Plus className="mr-2 size-4" />Создать чат</Button></div>}
        </section>

        {showDetails && selectedChat && (
          <ChatDetails
            chat={selectedChat}
            userId={user.id}
            friends={friends}
            joinRequests={joinRequests}
            onClose={() => setShowDetails(false)}
            onOpenSettings={() => openChatSettings(selectedChat)}
            onShareInviteLink={() => void shareInviteLink()}
            onPickChatAvatar={() => chatAvatarInputRef.current?.click()}
            onRemoveChatAvatar={removeChatAvatar}
            uploadingChatAvatar={uploadingChatAvatar}
            detailSearch={detailSearch}
            onDetailSearchChange={setDetailSearch}
            onToggleSearch={() => setDetailSearch((value) => value ? "" : " ")}
            detailResults={detailResults}
            onAddUser={addFriendToChat}
            onSendFriendRequest={sendFriendRequest}
            onOpenDirectChat={openDirectChat}
            onRemoveFriend={removeFriend}
            onRespondJoinRequest={respondJoinRequest}
            onRemoveMember={removeMember}
            onDeleteChat={deleteSelectedChat}
          />
        )}
      </div>

      <input ref={profileAvatarInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadProfileAvatar(file); event.currentTarget.value = ""; }} />
      <input ref={chatAvatarInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadChatAvatar(file); event.currentTarget.value = ""; }} />
      {showProfileSettings && (
        <ProfileSettingsDialog
          user={user}
          name={profileName}
          onNameChange={setProfileName}
          saving={savingProfile}
          uploadingAvatar={uploadingProfileAvatar}
          onSubmit={saveProfileSettings}
          onClose={() => setShowProfileSettings(false)}
          onPickAvatar={() => profileAvatarInputRef.current?.click()}
          onRemoveAvatar={removeProfileAvatar}
        />
      )}
      {editingChat && (
        <EditChatDialog
          name={editChatName}
          onNameChange={setEditChatName}
          visibility={editChatVisibility}
          onVisibilityChange={setEditChatVisibility}
          saving={savingChat}
          onSubmit={saveChatSettings}
          onClose={() => setEditingChat(null)}
        />
      )}
      {showCreate && (
        <CreateChatDialog
          name={createName}
          onNameChange={setCreateName}
          visibility={createVisibility}
          onVisibilityChange={setCreateVisibility}
          creating={creating}
          onSubmit={createNewChat}
          onClose={() => setShowCreate(false)}
        />
      )}
    </main>
  );
}

