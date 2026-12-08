import { Activity, ShieldCheck, UserCog } from "lucide-react";

export const sourceStyles: Record<string, { label: string; badge: string; iconBg: string; icon: React.ReactNode }> = {
  ADMIN: {
    label: "Администратор",
    badge: "bg-violet-500/10 text-violet-600 ring-1 ring-inset ring-violet-500/20 dark:text-violet-300",
    iconBg: "bg-violet-500/10 text-violet-600 dark:text-violet-300",
    icon: <ShieldCheck className="size-4" />,
  },
  USER: {
    label: "Пользователь",
    badge: "bg-sky-500/10 text-sky-600 ring-1 ring-inset ring-sky-500/20 dark:text-sky-300",
    iconBg: "bg-sky-500/10 text-sky-600 dark:text-sky-300",
    icon: <UserCog className="size-4" />,
  },
  SYSTEM: {
    label: "Система",
    badge: "bg-amber-500/10 text-amber-600 ring-1 ring-inset ring-amber-500/20 dark:text-amber-300",
    iconBg: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
    icon: <Activity className="size-4" />,
  },
};
