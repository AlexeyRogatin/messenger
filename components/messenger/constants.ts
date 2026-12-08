import type { ChatActivityKind } from "@/lib/contracts";

export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:8080";

export const EMOJI_LIST = ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😍", "🥰", "😘", "😎", "🤩", "🥳", "😏", "😢", "😭", "😡", "🤔", "🤗", "🤝", "👏", "👍", "👎", "🙏", "💪", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "💔", "🔥", "🎉", "✨", "⭐", "💯", "✅", "❌", "👀", "🙌", "🤦", "🤷"];

export const activityLabels: Record<ChatActivityKind, string> = {
  idle: "",
  typing: "печатает",
  choosing_emoji: "выбирает смайлик",
  choosing_attachment: "выбирает вложение",
};
