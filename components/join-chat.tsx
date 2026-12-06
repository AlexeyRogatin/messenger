"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, LoaderCircle, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ApiError, apiJoinByCode, apiWhoami } from "@/lib/api";

export function JoinChat({ code }: { code: string }) {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ready" | "joining" | "done" | "requested" | "error">("loading");
  const [message, setMessage] = useState("Проверяем приглашение…");

  useEffect(() => {
    apiWhoami()
      .then(() => setState("ready"))
      .catch((error) => {
        if (error instanceof ApiError && error.status === 401) router.replace(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
        else {
          setMessage("Не удалось проверить сессию");
          setState("error");
        }
      });
  }, [code, router]);

  async function join() {
    setState("joining");
    try {
      const result = await apiJoinByCode(code);
      if (result.joined) {
        setState("done");
        setMessage(result.alreadyMember ? "Вы уже состоите в этом чате" : "Вы присоединились к чату");
      } else {
        setState("requested");
        setMessage("Заявка отправлена создателю чата. Вы получите доступ после одобрения.");
      }
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Ссылка недействительна");
    }
  }

  return <main className="flex min-h-svh items-center justify-center bg-muted/30 p-4"><div className="absolute right-4 top-4"><ThemeToggle /></div><div className="w-full max-w-md rounded-2xl border bg-card p-7 text-center shadow-sm"><div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">{state === "done" ? <CheckCircle2 className="size-7" /> : <LockKeyhole className="size-7" />}</div><h1 className="text-xl font-semibold">Приглашение в Messenger</h1><p className="mt-2 text-sm text-muted-foreground">{message}</p><div className="mt-6 flex justify-center gap-2">{state === "ready" && <Button onClick={join}>Присоединиться</Button>}{state === "joining" && <Button disabled><LoaderCircle className="mr-2 size-4 animate-spin" />Подключаем…</Button>}{(state === "done" || state === "requested") && <Button onClick={() => router.replace("/chats")}>{state === "requested" ? "Вернуться в Messenger" : "Открыть чаты"}</Button>}{state === "error" && <Button variant="outline" onClick={() => router.replace("/chats")}><ArrowLeft className="mr-2 size-4" />В мессенджер</Button>}</div></div></main>;
}
