"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { io, Socket } from "socket.io-client";
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCheck,
  CircleHelp,
  Compass,
  Crown,
  FileText,
  Globe2,
  LogOut,
  MessageCircle,
  PanelRight,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smile,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { ContextMenu } from "radix-ui";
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

const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:8080";
const EMOJI_LIST = ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😍", "🥰", "😘", "😎", "🤩", "🥳", "😏", "😢", "😭", "😡", "🤔", "🤗", "🤝", "👏", "👍", "👎", "🙏", "💪", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "💔", "🔥", "🎉", "✨", "⭐", "💯", "✅", "❌", "👀", "🙌", "🤦", "🤷"];
type SidebarTab = "chats" | "friends" | "discover" | "invites";

type DiscoverChat = {
  id: number;
  name: string | null;
  description: string | null;
  visibility: ChatVisibility;
  icon: AttachmentDto | null;
  _count: { members: number; messages: number };
  createdBy: { id: number; name: string };
  joinRequests: Array<{ status: "PENDING" | "ACCEPTED" | "DECLINED" }>;
};

export function Messenger() {
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [chats, setChats] = useState<ChatDto[]>([]);
  const [selectedChat, setSelectedChat] = useState<ChatDto | null>(null);
  const [urlChatId, setUrlChatId] = useState<number | null>(null);
  const [urlChatReady, setUrlChatReady] = useState(false);
  const [messages, setMessages] = useState<MessageDto[]>([]);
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
  selectedChatRef.current = selectedChat;
  const chatUrlLoadRef = useRef(0);
  const previousUrlChatIdRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingAttachmentsRef = useRef(pendingAttachments);
  pendingAttachmentsRef.current = pendingAttachments;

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
    Promise.all([apiWhoami(), refreshSidebar()])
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
    return () => {
      active = false;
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
    if (!urlChatReady || loading || !user) return;

    if (urlChatId === null) {
      const hadUrlChat = previousUrlChatIdRef.current !== null;
      previousUrlChatIdRef.current = null;
      if (hadUrlChat) {
        setSelectedChat(null);
        setMessages([]);
        setChatActivities([]);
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
    if (!user) return;
    const socket = io(socketUrl, { withCredentials: true, transports: ["websocket", "polling"] });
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
        if (message.fromId !== user.id) socket.emit("chat:read", { chatId: message.chatId });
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
      if (payload.userId === user.id) setUser((current) => current ? { ...current, status: payload.status } : current);
      setFriends((current) => current.map((friend) => friend.id === payload.userId ? { ...friend, status: payload.status } : friend));
      setFriendSearchResults((current) => current.map((item) => item.id === payload.userId ? { ...item, status: payload.status } : item));
      setChats((current) => current.map((chat) => ({
        ...chat,
        members: chat.members.map((member) => member.userId === payload.userId ? { ...member, user: { ...member.user, status: payload.status } } : member),
      })));
    });
    socket.on("chat:activity", (payload: SocketChatActivity) => {
      if (selectedChatRef.current?.id !== payload.chatId || payload.userId === user.id) return;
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
      const mergeUpdatedUser = (existing: ChatDto["members"][number]["user"]) => ({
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
    if (!selectedChat) {
      setMessages([]);
      setChatActivities([]);
      setPendingAttachments([]);
      return;
    }
    let active = true;
    setLoadingMessages(true);
    setChatActivities([]);
    setPendingAttachments([]);
    apiGetMessages(selectedChat.id)
      .then((result) => {
        if (!active) return;
        setMessages(result.messages);
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Не удалось загрузить сообщения");
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });
    return () => {
      active = false;
      if (typingActivityTimeoutRef.current) {
        clearTimeout(typingActivityTimeoutRef.current);
        typingActivityTimeoutRef.current = null;
      }
      sendChatActivity("idle", selectedChat.id);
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
    setMessageQuery("");
    setMessageSearchResults([]);
    setShowMessageSearch(false);
  }, [selectedChat?.id]);

  useEffect(() => {
    const query = messageQuery.trim();
    if (!selectedChat || query.length < 2) {
      setMessageSearchResults([]);
      setSearchingMessages(false);
      return;
    }
    let active = true;
    const timeout = setTimeout(() => {
      setSearchingMessages(true);
      apiSearchMessages(selectedChat.id, query)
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
      setFriendSearchResults([]);
      return;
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
      setDetailResults([]);
      return;
    }
    const timeout = setTimeout(() => {
      apiSearchUsers(detailSearch).then((result) => setDetailResults(result.users)).catch(() => setDetailResults([]));
    }, 250);
    return () => clearTimeout(timeout);
  }, [detailSearch]);

  useEffect(() => {
    if (!selectedChat || selectedChat.kind !== "GROUP" || selectedChat.visibility !== "REQUEST" || selectedChat.creatorId !== user?.id || !showDetails) {
      setJoinRequests([]);
      return;
    }
    let active = true;
    apiGetChatJoinRequests(selectedChat.id)
      .then((result) => { if (active) setJoinRequests(result.requests); })
      .catch(() => { if (active) setJoinRequests([]); });
    return () => { active = false; };
  }, [selectedChat?.id, selectedChat?.visibility, selectedChat?.creatorId, showDetails, user?.id]);

  const pendingIncoming = useMemo(() => friendRequests.filter((request) => request.receiver.id === user?.id), [friendRequests, user?.id]);
  const activityLabels: Record<ChatActivityKind, string> = {
    idle: "",
    typing: "печатает",
    choosing_emoji: "выбирает смайлик",
    choosing_attachment: "выбирает вложение",
  };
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
    if (!selectedChat || !user || selectedChat.kind !== "GROUP" || selectedChat.creatorId !== user.id) return;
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
    if (!selectedChat || !user || selectedChat.creatorId !== user.id) return;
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

  return (
    <main className="flex h-svh min-h-[620px] flex-col overflow-hidden bg-background">
      <header className="flex h-16 shrink-0 items-center justify-between border-b px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><MessageCircle className="size-5" /></div>
          <div>
            <p className="font-semibold leading-5">Messenger</p>
            <p className="text-[11px] text-muted-foreground">{connected ? "Подключено в реальном времени" : "Нет соединения с сервером событий"}</p>
          </div>
          <span className={`ml-1 size-2 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`} />
        </div>
        <div className="flex items-center gap-2">
          {user.role === "ADMIN" && <Button variant="ghost" size="sm" onClick={() => router.push("/admin")}><ShieldCheck className="mr-2 size-4" />Админ</Button>}
          <ThemeToggle />
          <div className="flex items-center gap-2 border-l pl-3">
            <button type="button" title="Настройки профиля" onClick={openProfileSettings} className="rounded-full outline-none ring-offset-background transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring">
              <AvatarImage attachment={user.avatar} label={user.name} sizeClassName="size-9" />
            </button>
            <div className="flex min-w-0 flex-col">
              <button type="button" onClick={openProfileSettings} className="max-w-32 truncate text-left text-sm font-medium hover:text-primary" title="Изменить профиль">{user.name}</button>
              <span className="hidden h-5 text-[10px] text-muted-foreground sm:block">{user.status === "ONLINE" ? "В сети" : user.status === "AWAY" ? "Отошёл" : "Не в сети"}</span>
            </div>
          </div>
          <Button size="icon" variant="ghost" aria-label="Выйти" onClick={signOut} disabled={loggingOut}><LogOut className="size-4" /></Button>
        </div>
      </header>

      {toast && <Toast
        key={toast.id}
        message={toast.message}
        variant={/заявка.*отправлен|приглашение.*скопирован|приглашение.*отправлен/i.test(toast.message) ? "success" : "error"}
        duration={/заявка.*отправлен|приглашение.*скопирован|приглашение.*отправлен/i.test(toast.message) ? 4_200 : 6_500}
        onDismiss={() => setToast(null)}
      />}

      <div className="flex min-h-0 flex-1">
        <aside className={`${showMobileChat ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r bg-card md:w-[320px] lg:w-[360px]`}>
          <div className="flex items-center justify-between px-4 pb-3 pt-4">
            <div><h1 className="text-lg font-semibold">Сообщения</h1><p className="text-xs text-muted-foreground">{chats.length} чатов · {friends.length} друзей</p></div>
            <Button size="icon" onClick={() => setShowCreate(true)} aria-label="Создать чат"><Plus className="size-4" /></Button>
          </div>
          <nav className="grid grid-cols-4 gap-1 px-3 pb-3">
            <SidebarTabButton active={tab === "chats"} onClick={() => setTab("chats")} icon={<MessageCircle />} label="Чаты" />
            <SidebarTabButton active={tab === "friends"} onClick={() => setTab("friends")} icon={<Users />} label="Друзья" />
            <SidebarTabButton active={tab === "discover"} onClick={() => setTab("discover")} icon={<Compass />} label="Обзор" />
            <SidebarTabButton active={tab === "invites"} onClick={() => setTab("invites")} icon={<Archive />} label="Заявки" count={pendingIncoming.length + chatInvites.length} />
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            {tab === "chats" && <>
              {chats.length ? chats.map((chat) => <ChatContextMenu key={chat.id} chat={chat} userId={user.id} onOpen={() => selectChat(chat)} onEdit={() => openChatSettings(chat)} onLeave={() => leaveChat(chat)} onDelete={() => deleteChat(chat)} onShare={() => void shareInviteLink(chat)}><ChatRow chat={chat} userId={user.id} active={selectedChat?.id === chat.id} onClick={() => selectChat(chat)} /></ChatContextMenu>) : <EmptyState title="Пока нет чатов" text="Создайте первый чат или найдите открытый в обзоре." />}
            </>}
            {tab === "friends" && <>
              <div className="mb-4 space-y-2 px-2">
                <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Найти пользователя по имени или email" value={friendSearch} onChange={(event) => setFriendSearch(event.target.value)} /></div>
                {friendSearch.trim().length >= 2 && <div className="rounded-xl border bg-background p-2">
                  {friendSearchResults.length ? friendSearchResults.map((item) => {
                    const isFriend = friends.some((friend) => friend.id === item.id);
                    const existingRequest = friendRequests.find((request) => (request.sender.id === user.id && request.receiver.id === item.id) || (request.receiver.id === user.id && request.sender.id === item.id));
                    const incoming = existingRequest?.receiver.id === user.id;
                    return <UserContextMenu
                      key={item.id}
                      isFriend={isFriend}
                      canAddFriend={!isFriend && !existingRequest}
                      onMessage={() => { if (isFriend) openDirectChat(item.id); }}
                      onAddFriend={() => sendFriendRequest(item.id)}
                      onRemoveFriend={() => removeFriend(item.id)}
                    >
                      <div className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg p-2 hover:bg-muted">
                        <div className="min-w-0 flex-1"><UserLine name={item.name} subtitle={item.email} status={item.status} avatar={item.avatar} /></div>
                        {isFriend ? <span className="shrink-0 text-[10px] text-muted-foreground">Уже друзья</span> : existingRequest ? <span className="shrink-0 text-[10px] text-muted-foreground">{incoming ? "Есть входящая заявка" : "Заявка отправлена"}</span> : <Button size="sm" variant="outline" onClick={() => sendFriendRequest(item.id)}><UserPlus className="mr-1 size-3.5" />Добавить</Button>}
                      </div>
                    </UserContextMenu>;
                  }) : <p className="p-2 text-sm text-muted-foreground">Пользователи не найдены</p>}
                </div>}
                {friendSearch.trim().length > 0 && friendSearch.trim().length < 2 && <p className="px-1 text-xs text-muted-foreground">Введите не менее двух символов</p>}
              </div>
              {friends.length ? friends.map((friend) => <UserContextMenu key={friend.id} isFriend onMessage={() => openDirectChat(friend.id)} onRemoveFriend={() => removeFriend(friend.id)}>
                <div className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl px-3 py-3 hover:bg-muted">
                  <div className="min-w-0 flex-1"><UserLine name={friend.name} subtitle={friend.email} status={friend.status} avatar={friend.avatar} /></div>
                  <Button size="sm" variant="ghost" className="shrink-0" onClick={() => openDirectChat(friend.id)} aria-label={`Написать ${friend.name}`}><MessageCircle className="size-4" /></Button>
                </div>
              </UserContextMenu>) : <EmptyState title="Друзей пока нет" text="Найдите пользователя выше и отправьте заявку в друзья." />}
            </>}
            {tab === "discover" && <>
              <div className="px-2 pb-3"><Input value={discoverQuery} onChange={(event) => setDiscoverQuery(event.target.value)} placeholder="Поиск чатов" /></div>
              {discoverChats.length ? discoverChats.map((chat) => <div key={chat.id} className="mb-2 rounded-xl border p-3"><div className="flex items-start justify-between gap-2"><div className="flex size-10 shrink-0 items-center justify-center"><AvatarImage attachment={chat.icon} label={chat.name || "Чат"} sizeClassName="size-10" /></div><div className="min-w-0"><p className="truncate font-medium">{chat.name || "Без названия"}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{chat.description || (chat.visibility === "REQUEST" ? "Вступление после одобрения создателем" : "Открытый чат")}</p><p className="mt-2 text-[11px] text-muted-foreground">{chat._count.members} участников · {chat.visibility === "REQUEST" ? "вступление по заявке" : "открытый доступ"} · создал {chat.createdBy.name}</p></div><Globe2 className="size-4 shrink-0 text-muted-foreground" /></div><Button size="sm" className="mt-3 w-full" disabled={chat.joinRequests.some((request) => request.status === "PENDING")} onClick={() => joinDiscoveredChat(chat.id)}>{chat.joinRequests.some((request) => request.status === "PENDING") ? "Заявка отправлена" : chat.visibility === "REQUEST" ? "Подать заявку" : "Вступить"}</Button></div>) : <EmptyState title="Чаты не найдены" text="Измените запрос или создайте чат с открытым доступом либо вступлением по заявке." />}
            </>}
            {tab === "invites" && <>
              {pendingIncoming.length > 0 && <section className="mb-4"><p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Заявки в друзья</p>{pendingIncoming.map((request) => <div key={request.id} className="mb-2 rounded-xl border p-3"><UserLine name={request.sender.name} subtitle={request.sender.email} status={request.sender.status} avatar={request.sender.avatar} /><div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={() => respondFriendRequest(request.id, "accept")}>Принять</Button><Button size="sm" variant="outline" className="flex-1" onClick={() => respondFriendRequest(request.id, "decline")}>Отклонить</Button></div></div>)}</section>}
              {chatInvites.length > 0 && <section><p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Приглашения в чаты</p>{chatInvites.map((invite) => <div key={invite.id} className="mb-2 flex items-start gap-3 rounded-xl border p-3"><AvatarImage attachment={invite.chat.icon} label={invite.chat.name || "Чат"} sizeClassName="size-10" rounded="rounded-xl" /><div className="min-w-0 flex-1"><p className="font-medium">{invite.chat.name || "Групповой чат"}</p><p className="mt-1 text-xs text-muted-foreground">Приглашение от {invite.inviter.name}{invite.chat.visibility === "REQUEST" ? " · доступ после одобрения" : ""}</p><div className="mt-3 flex gap-2"><Button size="sm" className="flex-1" onClick={() => respondChatInvite(invite.id, "accept")}>Принять</Button><Button size="sm" variant="outline" className="flex-1" onClick={() => respondChatInvite(invite.id, "decline")}>Отклонить</Button></div></div></div>)}</section>}
              {!pendingIncoming.length && !chatInvites.length && <EmptyState title="Нет новых заявок" text="Здесь появятся заявки в друзья и приглашения в закрытые чаты." />}
            </>}
          </div>
        </aside>

        <section
          className={`${showMobileChat ? "flex" : "hidden md:flex"} relative min-w-0 flex-1 flex-col bg-background`}
          onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); setDraggingFiles(true); } }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingFiles(false); }}
          onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); void uploadFiles(event.dataTransfer.files); }}
        >
          {draggingFiles && selectedChat && <div className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/90 text-sm font-medium text-primary">Перетащите файлы сюда</div>}
          {selectedChat ? <>
            <div className="flex h-[68px] shrink-0 items-center justify-between border-b px-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <Button className="md:hidden" size="icon" variant="ghost" onClick={() => clearSelectedChat(true)} aria-label="Назад"><ArrowLeft className="size-4" /></Button>
                <AvatarImage attachment={selectedChat.kind === "DIRECT" ? selectedChat.members.find((member) => member.userId !== user.id)?.user.avatar ?? null : selectedChat.icon} label={getChatTitle(selectedChat, user.id)} sizeClassName="size-10" />
                <div className="min-w-0"><h2 className="truncate font-semibold">{getChatTitle(selectedChat, user.id)}</h2><p className="text-xs text-muted-foreground">{selectedChat.kind === "DIRECT" ? "Личный диалог" : `${selectedChat.memberCount ?? selectedChat.members.length} участников · ${selectedChat.visibility === "PUBLIC" ? "Открытый чат" : selectedChat.visibility === "REQUEST" ? "Вступление по заявке" : "Закрытый чат"}`}</p></div>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" aria-label="Поиск по сообщениям" onClick={() => setShowMessageSearch((value) => !value)}><Search className="size-4" /></Button>
                {selectedChat.kind === "GROUP" && <Button variant="ghost" size="icon" aria-label="Поделиться приглашением" onClick={() => void shareInviteLink()}><Share2 className="size-4" /></Button>}
                <Button variant="ghost" size="icon" aria-label="Информация о чате" onClick={() => setShowDetails((value) => !value)}><PanelRight className="size-4" /></Button>
              </div>
            </div>
            {showMessageSearch && <div className="shrink-0 border-b bg-muted/20 px-3 py-3 sm:px-6"><div className="mx-auto flex max-w-3xl items-center gap-2"><Input autoFocus value={messageQuery} onChange={(event) => setMessageQuery(event.target.value)} placeholder="Поиск по сообщениям этого чата" /><Button size="icon" variant="ghost" onClick={() => { setShowMessageSearch(false); setMessageQuery(""); setMessageSearchResults([]); }} aria-label="Закрыть поиск"><X className="size-4" /></Button></div>{messageQuery.trim().length >= 2 && <div className="mx-auto mt-2 max-h-44 max-w-3xl overflow-y-auto rounded-lg border bg-background">{searchingMessages ? <p className="p-3 text-xs text-muted-foreground">Ищем сообщения…</p> : messageSearchResults.length ? messageSearchResults.map((item) => <button key={item.id} type="button" className="block w-full border-b px-3 py-2 text-left last:border-0 hover:bg-muted" onClick={() => setMessages((current) => [...current.filter((message) => message.id !== item.id), item].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()))}><span className="text-[11px] font-medium">{item.from.name} · {formatTime(item.createdAt)}</span>{item.text && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.text}</span>}{item.attachments.length > 0 && <span className="mt-0.5 block truncate text-xs text-primary/80">{item.attachments.map((attachment) => attachment.fileName).join(" · ")}</span>}</button>) : <p className="p-3 text-xs text-muted-foreground">Совпадений не найдено</p>}</div>}</div>}
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-8">
              <div className="mx-auto flex max-w-3xl flex-col gap-3">
                {loadingMessages ? <p className="py-10 text-center text-sm text-muted-foreground">Загружаем сообщения…</p> : messages.length ? messages.map((message) => <MessageBubble
                  key={message.id}
                  message={message}
                  own={message.fromId === user.id}
                  currentUserId={user.id}
                  chatId={selectedChat.id}
                  onSave={saveMessage}
                  onDelete={removeMessage}
                  onReact={toggleReaction}
                  onActivity={(activity) => sendChatActivity(activity, selectedChat.id)}
                  onError={setError}
                />) : <div className="my-auto flex min-h-64 flex-col items-center justify-center text-center"><div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-muted"><MessageCircle className="size-6 text-muted-foreground" /></div><h3 className="font-medium">Начните разговор</h3><p className="mt-1 max-w-xs text-sm text-muted-foreground">Напишите первое сообщение — оно появится у всех участников чата.</p></div>}
                {activityTexts.length > 0 && <p className="pl-2 text-xs text-muted-foreground">{activityTexts.join(" · ")}…</p>}
              </div>
            </div>
            <form onSubmit={sendMessage} className="relative border-t bg-card/70 px-3 py-3 backdrop-blur sm:px-6 sm:py-4">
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
              <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border bg-background p-2 shadow-sm transition-shadow focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10">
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
          </> : <div className="flex flex-1 flex-col items-center justify-center px-6 text-center"><div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-muted"><MessageCircle className="size-7 text-muted-foreground" /></div><h2 className="text-lg font-semibold">Выберите чат</h2><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Выберите диалог слева или создайте новый, чтобы начать общение.</p><Button className="mt-5" onClick={() => setShowCreate(true)}><Plus className="mr-2 size-4" />Создать чат</Button></div>}
        </section>

        {showDetails && selectedChat && <aside className="absolute inset-y-16 right-0 z-20 flex w-full max-w-[340px] flex-col border-l bg-card shadow-xl md:static md:inset-auto md:shadow-none"><div className="flex h-[68px] items-center justify-between border-b px-4"><h3 className="font-semibold">Информация о чате</h3><Button size="icon" variant="ghost" onClick={() => setShowDetails(false)}><X className="size-4" /></Button></div><div className="flex-1 overflow-y-auto p-4"><div className="mb-5 text-center"><div className="mx-auto flex justify-center"><AvatarImage attachment={selectedChat.kind === "DIRECT" ? selectedChat.members.find((member) => member.userId !== user.id)?.user.avatar ?? null : selectedChat.icon} label={getChatTitle(selectedChat, user.id)} sizeClassName="size-20" rounded="rounded-2xl" /></div><p className="mt-3 font-semibold">{getChatTitle(selectedChat, user.id)}</p><p className="mt-1 text-xs text-muted-foreground">{selectedChat.description || (selectedChat.visibility === "PUBLIC" ? "Открытый чат" : selectedChat.visibility === "REQUEST" ? "Вступление по заявке" : "Закрытый чат")}</p></div>
          {selectedChat.kind === "GROUP" && selectedChat.creatorId === user.id && <div className="mb-4 flex gap-2"><Button variant="outline" className="flex-1" disabled={uploadingChatAvatar} onClick={() => chatAvatarInputRef.current?.click()}>{uploadingChatAvatar ? "Загрузка…" : selectedChat.icon ? "Изменить аватар" : "Добавить аватар"}</Button>{selectedChat.icon && <Button variant="outline" disabled={uploadingChatAvatar} onClick={removeChatAvatar}>Убрать</Button>}</div>}
          {selectedChat.kind === "GROUP" && (selectedChat.members.find((member) => member.userId === user.id)?.role === "OWNER" || selectedChat.members.find((member) => member.userId === user.id)?.role === "ADMIN") && <Button variant="outline" className="mb-2 w-full" onClick={() => openChatSettings(selectedChat)}><Pencil className="mr-2 size-4" />Настроить чат</Button>}
          {selectedChat.kind === "GROUP" && <Button variant="outline" className="mb-5 w-full" onClick={() => void shareInviteLink()}><Share2 className="mr-2 size-4" />Поделиться приглашением</Button>}
          {selectedChat.visibility === "REQUEST" && selectedChat.creatorId === user.id && <section className="mb-5">
             <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Заявки на вступление</p><span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">{joinRequests.length}</span></div>
             {joinRequests.length ? joinRequests.map((request) => <div key={request.id} className="mb-2 rounded-xl border p-3">
               <UserLine name={request.user.name} subtitle={request.user.email} status={request.user.status} avatar={request.user.avatar} />
               <div className="mt-3 flex gap-2">
                 <Button size="sm" className="flex-1" onClick={() => void respondJoinRequest(request.id, "accept")}>Принять</Button>
                 <Button size="sm" variant="outline" className="flex-1" onClick={() => void respondJoinRequest(request.id, "decline")}>Отклонить</Button>
               </div>
             </div>) : <p className="text-xs text-muted-foreground">Новых заявок пока нет.</p>}
           </section>}
           <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold">Участники ({selectedChat.members.length})</p>{selectedChat.kind === "GROUP" && <Button size="sm" variant="ghost" onClick={() => setDetailSearch((value) => value ? "" : " ")}><UserPlus className="size-4" /></Button>}</div>
          {selectedChat.kind === "GROUP" && <><Input className="mb-3" placeholder="Найти пользователя для приглашения" value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} />
          {detailResults.map((item) => <div key={item.id} className="mb-2 flex items-center justify-between gap-2"><UserContextMenu isFriend={friends.some((friend) => friend.id === item.id)} canAddFriend={!friends.some((friend) => friend.id === item.id)} onMessage={() => { if (friends.some((friend) => friend.id === item.id)) openDirectChat(item.id); }} onAddFriend={() => sendFriendRequest(item.id)} onRemoveFriend={() => removeFriend(item.id)}><UserLine name={item.name} subtitle={item.email} status={item.status} avatar={item.avatar} /></UserContextMenu><Button size="sm" variant="outline" onClick={() => addFriendToChat(item.id)}>Пригласить</Button></div>)}</>}
          {selectedChat.members.map((member) => {
             const isFriend = friends.some((friend) => friend.id === member.userId);
             const person = <UserLine name={member.user.name} subtitle={`${member.role === "OWNER" ? "Создатель" : member.role === "ADMIN" ? "Администратор" : "Участник"}`} status={member.user.status} avatar={member.user.avatar} />;
             return <div key={member.id} className="flex items-center justify-between gap-2 rounded-lg py-2">
               <div className="min-w-0 flex-1">
                 {member.userId === user.id ? <UserLine name={member.user.name} subtitle="Вы" status={member.user.status} avatar={member.user.avatar} /> :
                   <UserContextMenu isFriend={isFriend} canAddFriend={!isFriend} onMessage={() => { if (isFriend) openDirectChat(member.userId); }} onAddFriend={() => sendFriendRequest(member.userId)} onRemoveFriend={() => removeFriend(member.userId)}>{person}</UserContextMenu>}
               </div>
               <div className="flex items-center gap-1">{member.role === "OWNER" && <Crown className="size-4 text-amber-500" />}{member.userId !== user.id && (selectedChat.members.find((item) => item.userId === user.id)?.role === "OWNER" || selectedChat.members.find((item) => item.userId === user.id)?.role === "ADMIN") && <Button size="icon" variant="ghost" aria-label="Исключить участника" onClick={() => removeMember(member.userId)}><X className="size-3.5" /></Button>}</div>
             </div>;
           })}
          {selectedChat.members.find((member) => member.userId === user.id)?.role === "OWNER" ? <Button variant="destructive" className="mt-5 w-full" onClick={deleteSelectedChat}>Удалить чат</Button> : <Button variant="outline" className="mt-5 w-full" onClick={() => removeMember(user.id)}>Покинуть чат</Button>}
        </div></aside>}
      </div>

      <input ref={profileAvatarInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadProfileAvatar(file); event.currentTarget.value = ""; }} />
      <input ref={chatAvatarInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadChatAvatar(file); event.currentTarget.value = ""; }} />
      {showProfileSettings && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingProfile && !uploadingProfileAvatar) setShowProfileSettings(false); }}><form onSubmit={saveProfileSettings} className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-semibold">Мой профиль</h2><p className="text-sm text-muted-foreground">Имя и фотография профиля</p></div><Button size="icon" variant="ghost" type="button" disabled={savingProfile || uploadingProfileAvatar} onClick={() => setShowProfileSettings(false)}><X className="size-4" /></Button></div><div className="mb-5 flex items-center gap-4"><AvatarImage attachment={user.avatar} label={user.name} sizeClassName="size-20" /><div className="flex flex-col gap-2"><Button type="button" variant="outline" size="sm" disabled={uploadingProfileAvatar} onClick={() => profileAvatarInputRef.current?.click()}>{uploadingProfileAvatar ? "Загрузка…" : user.avatar ? "Изменить фотографию" : "Загрузить фотографию"}</Button>{user.avatar && <Button type="button" variant="ghost" size="sm" disabled={uploadingProfileAvatar} onClick={removeProfileAvatar}>Удалить фотографию</Button>}<p className="text-[11px] text-muted-foreground">PNG, JPEG, WebP, GIF или AVIF · до 10 МБ</p></div></div><label className="mb-2 block text-sm font-medium" htmlFor="profile-name">Имя</label><Input id="profile-name" value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={50} /><p className="mt-2 text-xs text-muted-foreground">{user.email}</p><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="outline" disabled={savingProfile || uploadingProfileAvatar} onClick={() => setShowProfileSettings(false)}>Закрыть</Button><Button type="submit" disabled={!profileName.trim() || savingProfile || uploadingProfileAvatar}>{savingProfile ? "Сохранение…" : "Сохранить имя"}</Button></div></form></div>}
      {editingChat && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingChat) setEditingChat(null); }}><form onSubmit={saveChatSettings} className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-semibold">Настройки чата</h2><p className="text-sm text-muted-foreground">Измените название и доступность</p></div><Button size="icon" variant="ghost" type="button" disabled={savingChat} onClick={() => setEditingChat(null)}><X className="size-4" /></Button></div><label className="mb-2 block text-sm font-medium" htmlFor="edit-chat-name">Название</label><Input id="edit-chat-name" autoFocus value={editChatName} onChange={(event) => setEditChatName(event.target.value)} maxLength={80} /><p className="mb-2 mt-4 text-sm font-medium">Тип чата</p><div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
           <button type="button" onClick={() => setEditChatVisibility("PRIVATE")} className={`rounded-xl border p-3 text-left ${editChatVisibility === "PRIVATE" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50"}`}><p className="text-sm font-medium">Закрытый</p><p className="mt-1 text-xs text-muted-foreground">Только по приглашению</p></button>
           <button type="button" onClick={() => setEditChatVisibility("PUBLIC")} className={`rounded-xl border p-3 text-left ${editChatVisibility === "PUBLIC" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50"}`}><p className="text-sm font-medium">Открытый</p><p className="mt-1 text-xs text-muted-foreground">Вступление сразу</p></button>
           <button type="button" onClick={() => setEditChatVisibility("REQUEST")} className={`rounded-xl border p-3 text-left ${editChatVisibility === "REQUEST" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50"}`}><p className="text-sm font-medium">По заявке</p><p className="mt-1 text-xs text-muted-foreground">После одобрения</p></button>
         </div><p className="mt-3 text-xs text-muted-foreground">Ссылку-приглашение можно отправлять напрямую. Для чата по заявке новые участники сначала попадают в список заявок.</p><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="outline" disabled={savingChat} onClick={() => setEditingChat(null)}>Отмена</Button><Button type="submit" disabled={!editChatName.trim() || savingChat}>{savingChat ? "Сохранение…" : "Сохранить"}</Button></div></form></div>}
      {showCreate && <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}><form onSubmit={createNewChat} className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-semibold">Новый чат</h2><p className="text-sm text-muted-foreground">Создайте групповой чат</p></div><Button size="icon" variant="ghost" type="button" onClick={() => setShowCreate(false)}><X className="size-4" /></Button></div><label className="mb-2 block text-sm font-medium" htmlFor="chat-name">Название</label><Input id="chat-name" autoFocus value={createName} onChange={(event) => setCreateName(event.target.value)} placeholder="Например, Команда проекта" maxLength={80} /><p className="mb-2 mt-4 text-sm font-medium">Тип чата</p><div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
           <button type="button" onClick={() => setCreateVisibility("PRIVATE")} className={`rounded-xl border p-3 text-left ${createVisibility === "PRIVATE" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50"}`}><p className="text-sm font-medium">Закрытый</p><p className="mt-1 text-xs text-muted-foreground">По приглашениям</p></button>
           <button type="button" onClick={() => setCreateVisibility("PUBLIC")} className={`rounded-xl border p-3 text-left ${createVisibility === "PUBLIC" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50"}`}><p className="text-sm font-medium">Открытый</p><p className="mt-1 text-xs text-muted-foreground">Вступление сразу</p></button>
           <button type="button" onClick={() => setCreateVisibility("REQUEST")} className={`rounded-xl border p-3 text-left ${createVisibility === "REQUEST" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "hover:bg-muted/50"}`}><p className="text-sm font-medium">По заявке</p><p className="mt-1 text-xs text-muted-foreground">После одобрения</p></button>
         </div><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowCreate(false)}>Отмена</Button><Button type="submit" disabled={!createName.trim() || creating}>{creating ? "Создание…" : "Создать чат"}</Button></div></form></div>}
    </main>
  );
}

function SidebarTabButton({ active, onClick, icon, label, count }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count?: number }) {
  return <button type="button" onClick={onClick} className={`relative flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] font-medium transition-colors ${active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}>{icon}<span>{label}</span>{Boolean(count) && <span className="absolute right-2 top-1 rounded-full bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">{count}</span>}</button>;
}

function ChatContextMenu({ chat, userId, onOpen, onEdit, onLeave, onDelete, onShare, children }: {
  chat: ChatDto;
  userId: number;
  onOpen: () => void;
  onEdit: () => void;
  onLeave: () => void;
  onDelete: () => void;
  onShare: () => void;
  children: React.ReactNode;
}) {
  const membership = chat.members.find((member) => member.userId === userId);
  const canManage = membership?.role === "OWNER" || membership?.role === "ADMIN";
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLongPress = () => { if (longPressTimer.current) clearTimeout(longPressTimer.current); longPressTimer.current = null; };
  return <ContextMenu.Root>
    <ContextMenu.Trigger asChild><div className="contents" onPointerDown={(event) => { if (event.pointerType === "touch") { cancelLongPress(); const trigger = event.currentTarget; const clientX = event.clientX; const clientY = event.clientY; longPressTimer.current = setTimeout(() => { trigger.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY })); }, 550); } }} onPointerUp={cancelLongPress} onPointerLeave={cancelLongPress} onPointerCancel={cancelLongPress}>{children}</div></ContextMenu.Trigger>
    <ContextMenu.Portal>
      <ContextMenu.Content className="z-[120] min-w-52 overflow-hidden rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none">
        <ContextMenu.Item onSelect={onOpen} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent"><MessageCircle className="size-4" />Открыть чат</ContextMenu.Item>
        {chat.kind === "GROUP" && <ContextMenu.Item onSelect={onShare} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent"><Share2 className="size-4" />Поделиться приглашением</ContextMenu.Item>}
        {canManage && chat.kind === "GROUP" && <ContextMenu.Item onSelect={onEdit} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent"><Pencil className="size-4" />Настроить чат</ContextMenu.Item>}
        <ContextMenu.Separator className="my-1 h-px bg-border" />
        {membership?.role === "OWNER" ? <ContextMenu.Item onSelect={onDelete} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10"><Trash2 className="size-4" />Удалить чат</ContextMenu.Item> : <ContextMenu.Item onSelect={onLeave} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10"><LogOut className="size-4" />Покинуть чат</ContextMenu.Item>}
      </ContextMenu.Content>
    </ContextMenu.Portal>
  </ContextMenu.Root>;
}

function UserContextMenu({
  isFriend,
  canAddFriend = false,
  onMessage,
  onAddFriend,
  onRemoveFriend,
  children,
}: {
  isFriend: boolean;
  canAddFriend?: boolean;
  onMessage?: () => void;
  onAddFriend?: () => void;
  onRemoveFriend?: () => void;
  children: React.ReactNode;
}) {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLongPress = () => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };

  return <ContextMenu.Root>
    <ContextMenu.Trigger asChild>
      <div
        className="contents"
        onPointerDown={(event) => {
          if (event.pointerType !== "touch") return;
          cancelLongPress();
          const trigger = event.currentTarget;
          const clientX = event.clientX;
          const clientY = event.clientY;
          longPressTimer.current = setTimeout(() => {
            trigger.dispatchEvent(new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX,
              clientY,
            }));
          }, 500);
        }}
        onPointerUp={cancelLongPress}
        onPointerLeave={cancelLongPress}
        onPointerCancel={cancelLongPress}
      >
        {children}
      </div>
    </ContextMenu.Trigger>
    <ContextMenu.Portal>
      <ContextMenu.Content className="z-[120] min-w-52 overflow-hidden rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none">
        {isFriend && onMessage && <ContextMenu.Item onSelect={onMessage} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent"><MessageCircle className="size-4" />Написать сообщение</ContextMenu.Item>}
        {canAddFriend && onAddFriend && <ContextMenu.Item onSelect={onAddFriend} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent"><UserPlus className="size-4" />Добавить в друзья</ContextMenu.Item>}
        {isFriend && onRemoveFriend && <ContextMenu.Item onSelect={onRemoveFriend} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10"><Users className="size-4" />Удалить из друзей</ContextMenu.Item>}
      </ContextMenu.Content>
    </ContextMenu.Portal>
  </ContextMenu.Root>;
}

function ChatRow({ chat, userId, active, onClick }: { chat: ChatDto; userId: number; active: boolean; onClick: () => void }) {
  const last = chat.messages?.[0];
  const title = getChatTitle(chat, userId);
  const preview = !last
    ? `${chat.memberCount ?? chat.members.length} участников`
    : last.isSystem
      ? last.text || "Изменился состав участников"
      : `${last.from.name}: ${last.text || (last.attachments.length ? "Вложение" : "Сообщение")}`;
  const avatar = chat.kind === "DIRECT" ? chat.members.find((member) => member.userId !== userId)?.user.avatar ?? null : chat.icon;
  return <button type="button" onClick={onClick} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${active ? "bg-primary/10" : "hover:bg-muted"}`}><AvatarImage attachment={avatar} label={title} sizeClassName="size-11" /><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className={`truncate text-sm font-medium ${active ? "text-primary" : ""}`}>{title}</p><span className="shrink-0 text-[10px] text-muted-foreground">{last ? formatTime(last.createdAt) : ""}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{preview}</p></div></button>;
}

function getChatTitle(chat: ChatDto, userId: number) {
  if (chat.kind === "DIRECT") return chat.members.find((member) => member.userId !== userId)?.user.name || chat.name || "Личный диалог";
  return chat.name || "Без названия";
}

function AvatarImage({ attachment, label, sizeClassName = "size-9", rounded = "rounded-full" }: { attachment: AttachmentDto | null | undefined; label: string; sizeClassName?: string; rounded?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [attachment?.id]);
  return <div className={`flex ${sizeClassName} shrink-0 items-center justify-center overflow-hidden ${rounded} bg-muted text-sm font-semibold text-muted-foreground`}>
    {attachment && !failed ? <img src={`/api/attachments/${attachment.id}`} alt={`Аватар: ${label}`} className="size-full object-cover" onError={() => setFailed(true)} /> : label.trim().slice(0, 1).toUpperCase() || <Users className="size-5" />}
  </div>;
}

function UserLine({ name, subtitle, status, avatar }: { name: string; subtitle: string; status: UserDto["status"]; avatar?: AttachmentDto | null }) {
  return <div className="flex min-w-0 items-center gap-2"><div className="relative shrink-0"><AvatarImage attachment={avatar} label={name} sizeClassName="size-8" /><span className={`absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-card ${status === "ONLINE" ? "bg-emerald-500" : status === "AWAY" ? "bg-amber-400" : "bg-zinc-400"}`} /></div><div className="min-w-0"><p className="truncate text-xs font-medium">{name}</p><p className="truncate text-[10px] text-muted-foreground">{subtitle}</p></div></div>;
}

function MessageBubble({
  message,
  chatId,
  own,
  currentUserId,
  onSave,
  onDelete,
  onReact,
  onActivity,
  onError,
}: {
  message: MessageDto;
  chatId: number;
  own: boolean;
  currentUserId: number;
  onSave: (messageId: number, text: string, attachments: number[]) => Promise<boolean>;
  onDelete: (messageId: number) => void;
  onReact: (messageId: number, emoji: string) => void;
  onActivity: (activity: ChatActivityKind) => void;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);
  const [saving, setSaving] = useState(false);
  const [editAttachments, setEditAttachments] = useState<AttachmentDto[]>(message.attachments);
  const [newAttachmentIds, setNewAttachmentIds] = useState<number[]>([]);
  const [uploadingEditAttachment, setUploadingEditAttachment] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);
  const reactionGroups = message.reactions.reduce<Array<{ emoji: string; count: number; selected: boolean }>>((groups, reaction) => {
    const group = groups.find((item) => item.emoji === reaction.emoji);
    if (group) {
      group.count += 1;
      group.selected ||= reaction.userId === currentUserId;
    } else {
      groups.push({ emoji: reaction.emoji, count: 1, selected: reaction.userId === currentUserId });
    }
    return groups;
  }, []);

  useEffect(() => {
    if (!editing) {
      setDraft(message.text);
      setEditAttachments(message.attachments);
      setNewAttachmentIds([]);
    }
  }, [editing, message.text, message.attachments]);

  async function submitEdit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const saved = await onSave(message.id, draft, editAttachments.map((attachment) => attachment.id));
    setSaving(false);
    if (saved) setEditing(false);
  }

  async function addEditAttachments(files: FileList | null) {
    if (!files?.length || uploadingEditAttachment) return;
    setUploadingEditAttachment(true);
    onActivity("choosing_attachment");
    try {
      for (const file of Array.from(files)) {
        if (editAttachments.length >= 10) break;
        const result = await apiUploadAttachment(chatId, file);
        setEditAttachments((current) => [...current, result.attachment]);
        setNewAttachmentIds((current) => [...current, result.attachment.id]);
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : "Не удалось загрузить вложение");
    } finally {
      setUploadingEditAttachment(false);
      onActivity("idle");
    }
  }

  async function cancelEditing() {
    await Promise.allSettled(newAttachmentIds.map((id) => apiDeleteAttachment(id)));
    setEditing(false);
  }

  const edited = Boolean(message.editedAt);

  if (message.isSystem && message.systemEvent) {
    const event = message.systemEvent;
    const fallbackText = event.kind === "MEMBER_ADDED"
      ? event.actorId === event.targetId ? `${event.targetName} присоединился к чату` : `${event.actorName} добавил(а) ${event.targetName} в чат`
      : event.kind === "MEMBER_LEFT"
        ? `${event.targetName} покинул(а) чат`
        : `${event.actorName} удалил(а) ${event.targetName} из чата`;
    return <div className="py-1 text-center"><span className="inline-block rounded-full bg-muted/70 px-3 py-1 text-[11px] text-muted-foreground">{message.text || fallbackText}</span></div>;
  }

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
          <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-[72%] ${own ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border bg-card"}`}>
        <div className="mb-1 flex items-center justify-between gap-3">
          {!own && <div className="flex min-w-0 items-center gap-1.5"><AvatarImage attachment={message.from.avatar} label={message.from.name} sizeClassName="size-5" /><p className="truncate pt-0.5 text-[11px] font-semibold text-primary">{message.from.name}</p></div>}
          <div className="ml-auto" />
        </div>
        {editing ? (
          <form onSubmit={submitEdit} className="min-w-52 space-y-2">
            <textarea autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={10000} rows={Math.min(5, Math.max(2, draft.split("\n").length))} className="w-full resize-y rounded-lg border border-current/20 bg-background/10 p-2 text-sm text-inherit outline-none" />
            <div className="space-y-1.5">
              {editAttachments.map((attachment) => <div key={attachment.id} className="flex items-center justify-between gap-2 rounded-md bg-background/10 px-2 py-1 text-xs"><span className="truncate">{attachment.fileName}</span><button type="button" aria-label="Убрать вложение" onClick={() => { setEditAttachments((current) => current.filter((item) => item.id !== attachment.id)); if (newAttachmentIds.includes(attachment.id)) { void apiDeleteAttachment(attachment.id); setNewAttachmentIds((current) => current.filter((id) => id !== attachment.id)); } }} className="shrink-0 rounded p-1 hover:bg-black/10"><X className="size-3" /></button></div>)}
              <input ref={editFileRef} type="file" multiple className="hidden" accept="image/*,video/*,audio/*,.pdf,.txt,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx" onChange={(event) => { void addEditAttachments(event.target.files); event.target.value = ""; }} />
              <button type="button" disabled={uploadingEditAttachment || editAttachments.length >= 10} onClick={() => { onActivity("choosing_attachment"); const handleFocus = () => window.setTimeout(() => onActivity("idle"), 250); window.addEventListener("focus", handleFocus, { once: true }); editFileRef.current?.click(); }} className="rounded-md px-2 py-1 text-xs hover:bg-black/10 disabled:opacity-50"><Paperclip className="mr-1 inline size-3" />{uploadingEditAttachment ? "Загрузка…" : "Добавить вложения"}</button>
            </div>
            <div className="flex justify-end gap-1">
              <button type="button" className="rounded-md px-2 py-1 text-xs hover:bg-black/10" onClick={() => void cancelEditing()}>Отмена</button>
              <button type="submit" disabled={saving || uploadingEditAttachment || (!draft.trim() && !editAttachments.length)} className="flex items-center gap-1 rounded-md bg-black/10 px-2 py-1 text-xs disabled:opacity-50"><Check className="size-3" />Сохранить</button>
            </div>
          </form>
        ) : (
          <>
            {message.text && <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>}
            {message.attachments.map((attachment) => <MessageAttachment key={attachment.id} attachment={attachment} />)}
          </>
        )}
        {reactionGroups.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">
          {reactionGroups.map((reaction) => <button key={reaction.emoji} type="button" aria-label={`${reaction.emoji}, ${reaction.count} реакций`} aria-pressed={reaction.selected} onClick={() => onReact(message.id, reaction.emoji)} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${reaction.selected ? "border-primary/60 bg-primary/15" : "border-current/15 bg-background/10"}`}><span>{reaction.emoji}</span><span>{reaction.count}</span></button>)}
        </div>}
        <div className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${own ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
          {edited && <span>изменено ·</span>}
          <span>{formatTime(message.createdAt)}</span>
          {own && <CheckCheck className={`size-3 ${message.seenBy.some((reader) => reader.id !== currentUserId) ? "text-sky-300" : ""}`} />}
        </div>
          </div>
        </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-[120] min-w-48 overflow-hidden rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl outline-none">
          {own && !editing && <ContextMenu.Item onSelect={() => setEditing(true)} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent"><Pencil className="size-4" />Редактировать</ContextMenu.Item>}
          {own && <ContextMenu.Item onSelect={() => onDelete(message.id)} className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive outline-none focus:bg-destructive/10"><Trash2 className="size-4" />Удалить сообщение</ContextMenu.Item>}
          <ContextMenu.Sub onOpenChange={(open) => onActivity(open ? "choosing_emoji" : "idle")}>
            <ContextMenu.SubTrigger className="flex cursor-default items-center justify-between rounded-lg px-3 py-2 text-sm outline-none focus:bg-accent">Добавить реакцию <span>›</span></ContextMenu.SubTrigger>
            <ContextMenu.Portal>
              <ContextMenu.SubContent className="z-[130] grid max-h-[min(60dvh,16rem)] w-[min(16rem,calc(100vw-1rem))] grid-cols-8 gap-1 overflow-y-auto overscroll-contain rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl">
                {EMOJI_LIST.map((emoji) => <ContextMenu.Item key={emoji} onSelect={() => onReact(message.id, emoji)} className="flex size-7 cursor-default items-center justify-center rounded-md text-lg outline-none focus:bg-accent">{emoji}</ContextMenu.Item>)}
              </ContextMenu.SubContent>
            </ContextMenu.Portal>
          </ContextMenu.Sub>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function EmojiPicker({
  align,
  onSelect,
  onOpenChange,
  buttonClassName = "rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground",
  iconClassName = "size-4",
}: {
  align: "start" | "end";
  onSelect: (emoji: string) => void;
  onOpenChange?: (open: boolean) => void;
  buttonClassName?: string;
  iconClassName?: string;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState({ top: 8, left: 8, width: 280, height: 240 });

  useEffect(() => setMounted(true), []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const bounds = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const inset = 8;
    const width = Math.max(1, Math.min(304, viewportWidth - inset * 2));
    const height = Math.max(1, Math.min(280, viewportHeight - inset * 2));
    const minLeft = viewportLeft + inset;
    const maxLeft = viewportLeft + viewportWidth - width - inset;
    const preferredLeft = align === "end" ? bounds.right - width : bounds.left;
    const left = Math.max(minLeft, Math.min(maxLeft, preferredLeft));
    const spaceAbove = bounds.top - (viewportTop + inset);
    const spaceBelow = viewportTop + viewportHeight - inset - bounds.bottom;
    const placeAbove = spaceAbove >= Math.min(height, 180) || spaceAbove > spaceBelow;
    const top = placeAbove
      ? Math.max(viewportTop + inset, bounds.top - height - inset)
      : Math.min(viewportTop + viewportHeight - height - inset, bounds.bottom + inset);

    setPosition({ top, left, width, height });
  }, [align]);

  const setPickerOpen = useCallback((next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;

    updatePosition();
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setPickerOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPickerOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    window.visualViewport?.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("scroll", updatePosition);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      window.visualViewport?.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("scroll", updatePosition);
    };
  }, [open, updatePosition, setPickerOpen]);

  const menu = open && mounted ? createPortal(
    <div
      ref={menuRef}
      style={{ position: "fixed", top: position.top, left: position.left, width: position.width, height: position.height, maxHeight: "calc(100dvh - 16px)", paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      className="z-[100] grid grid-cols-8 gap-1 overflow-y-auto overscroll-contain rounded-xl border bg-card p-3 text-foreground shadow-xl"
    >
      {EMOJI_LIST.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className="rounded-md p-1.5 text-xl hover:bg-muted"
          onClick={() => {
            setPickerOpen(false);
            onSelect(emoji);
          }}
        >
          {emoji}
        </button>
      ))}
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title="Добавить эмодзи"
        aria-label="Добавить эмодзи"
        aria-expanded={open}
        className={buttonClassName}
        onClick={() => {
          if (!open) updatePosition();
          setPickerOpen(!open);
        }}
      >
        <Smile className={iconClassName} />
      </button>
      {menu}
    </>
  );
}

function MessageAttachment({ attachment }: { attachment: AttachmentDto }) {
  const url = `/api/attachments/${attachment.id}`;
  if (attachment.mimeType.startsWith("image/")) {
    return <a href={url} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-xl">
      <img src={url} alt={attachment.fileName} className="max-h-80 max-w-full rounded-xl object-contain" />
    </a>;
  }
  if (attachment.mimeType.startsWith("video/")) {
    return <video className="mt-2 max-h-80 max-w-full rounded-xl" controls preload="metadata" src={url} />;
  }
  if (attachment.mimeType.startsWith("audio/")) {
    return <div className="mt-2 min-w-56 rounded-lg bg-background/40 p-2"><p className="mb-2 truncate text-xs">{attachment.fileName}</p><audio className="max-w-full" controls preload="metadata" src={url} /></div>;
  }
  return <a href={url} download={attachment.fileName} className="mt-2 flex items-center gap-2 rounded-lg border border-current/20 px-3 py-2 text-xs underline-offset-2 hover:underline"><FileText className="size-4 shrink-0" /><span className="max-w-56 truncate">{attachment.fileName}</span><span className="text-[10px] opacity-70">{formatFileSize(attachment.fileSize)}</span></a>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="flex flex-col items-center px-5 py-12 text-center"><div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-muted"><CircleHelp className="size-5 text-muted-foreground" /></div><p className="text-sm font-medium">{title}</p><p className="mt-1 max-w-[220px] text-xs leading-5 text-muted-foreground">{text}</p></div>;
}

function formatTime(value: string | Date) {
  const date = new Date(value);
  return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}
