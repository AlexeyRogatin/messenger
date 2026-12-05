import { CloudUpload, MessageCircle, Zap } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const features = [
  {
    icon: Zap,
    title: "Мгновенные сообщения",
    text: "Доставка через WebSocket в реальном времени",
  },
  {
    icon: MessageCircle,
    title: "Живые чаты",
    text: "Статусы, индикаторы «печатает…» и история сообщений",
  },
  {
    icon: CloudUpload,
    title: "Вложения",
    text: "Файлы и картинки хранятся в облаке",
  },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh w-full lg:grid lg:grid-cols-2">
      {/* Бренд-панель (только на больших экранах) */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-zinc-950 p-12 text-zinc-100">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.35),transparent_55%)]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(168,85,247,0.25),transparent_45%)]" />

        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-zinc-800 p-2">
            <MessageCircle className="size-5 text-zinc-100" />
          </div>
          <span className="text-xl font-bold tracking-tight">Messenger</span>
        </div>

        <div className="max-w-md space-y-2">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            Общайтесь быстро. <br />
            Делитесь всем.
          </h1>
          <p className="mt-4 text-base leading-7 text-zinc-400">
            Современный мессенджер: чаты, файлы и события в реальном времени —
            всё в одном месте.
          </p>
          <ul className="mt-8 space-y-4">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-800">
                  <Icon className="size-4 text-zinc-300" />
                </div>
                <div>
                  <p className="font-medium text-zinc-200">{title}</p>
                  <p className="text-sm text-zinc-500">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-zinc-500">
          © 2026 Messenger. Демо-проект для обучения.
        </p>
      </aside>

      {/* Форма */}
      <main className="relative flex min-h-svh flex-col items-center justify-center p-6">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}