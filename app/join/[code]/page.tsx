import { JoinChat } from "@/components/join-chat";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinChat code={code} />;
}
