import { useState, useRef, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { Headphones, Mic, ArrowUpLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolHeader, ToolContent } from "@/components/ai-elements/tool";
import { useBank } from "./provider";
import { Heading } from "./shell";
import { beneficiaries, type BankMessage } from "@/lib/banking/state";
import { normalizeArabic } from "@/lib/banking/engine";
import { z } from "zod";
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("tool"), name: z.string() }),
  z.object({ type: z.literal("done"), message: z.unknown() }),
  z.object({ type: z.literal("error"), text: z.string() }),
]);
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: { transcript: string }[][] }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
export function Assistant() {
  const { state, refresh, act } = useBank();
  const [messages, setMessages] = useState<BankMessage[]>(state.messages);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"ready" | "submitted" | "streaming" | "error">("ready");
  const [listening, setListening] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);
  const recognition = useRef<Recognition | null>(null);
  useEffect(() => {
    ref.current?.focus();
    return () => {
      abort.current?.abort();
      recognition.current?.stop();
    };
  }, []);
  async function send(value: string) {
    if (!value.trim() || status === "submitted" || status === "streaming") return;
    const user: BankMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ type: "text", text: value }],
    };
    const id = crypto.randomUUID();
    setMessages((prev) => [...prev, user]);
    setText("");
    setStatus("submitted");
    ref.current?.focus();
    abort.current = new AbortController();
    try {
      const response = await fetch("/api/public/banking-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
        signal: abort.current.signal,
      });
      if (!response.ok || !response.body) throw new Error("تعذر الاتصال بالمساعد");
      setMessages((prev) => [
        ...prev,
        { id, role: "assistant", parts: [{ type: "text", text: "" }] },
      ]);
      const reader = response.body.getReader();
      let buffer = "";
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line) continue;
          const event = eventSchema.parse(JSON.parse(line));
          if (event.type === "delta") {
            setStatus("streaming");
            setMessages((prev) =>
              prev.map((m) =>
                m.id === id
                  ? { ...m, parts: [{ type: "text", text: (m.parts[0]?.text ?? "") + event.text }] }
                  : m,
              ),
            );
          }
          if (event.type === "tool")
            setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, tool: event.name } : m)));
          if (event.type === "error") throw new Error(event.text);
        }
      }
      await refresh();
      setStatus("ready");
    } catch (e) {
      if (e instanceof Error && e.name !== "AbortError") toast.error(e.message);
      setStatus("error");
    } finally {
      ref.current?.focus();
    }
  }
  function voice() {
    const windowWithSpeech = window as typeof window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const RecognitionClass =
      windowWithSpeech.SpeechRecognition ?? windowWithSpeech.webkitSpeechRecognition;
    if (!RecognitionClass) {
      toast.info("التعرف الصوتي غير متاح في هذا المتصفح. يمكنك الكتابة بدلًا منه.");
      return;
    }
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const r = new RecognitionClass();
    recognition.current = r;
    r.lang = "ar-SA";
    r.interimResults = false;
    r.onresult = (e) => {
      setText(e.results[0]?.[0]?.transcript ?? "");
      ref.current?.focus();
    };
    r.onerror = () => {
      setListening(false);
      toast.error("تعذر استخدام الميكروفون. راجعي الإذن أو اكتبي طلبك.");
    };
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  }
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.parts[0]?.text ?? "";
  const normalized = normalizeArabic(lastUser);
  const isTransfer = /حول|تحويل/.test(normalized);
  const amount = Number(lastUser.match(/\d+(?:\.\d+)?/)?.[0] ?? 0);
  const matches = isTransfer
    ? beneficiaries.filter((b) =>
        b.name.split(" ").some((n) => normalized.includes(normalizeArabic(n))),
      )
    : [];
  return (
    <>
      <Heading
        title="مساعدك المالي الذكي"
        subtitle="نسمعك، نفهم احتياجك، ونخلي خطواتك المالية أوضح."
      />
      <div className="chat-layout">
        <Conversation>
          <ConversationContent className="gap-6 px-1">
            {messages.length === 0 && (
              <div className="py-8 text-center">
                <div className="agent-emblem mx-auto mb-5 !border-primary text-primary">
                  <Headphones className="h-6 w-6" />
                </div>
                <h3 className="text-2xl font-medium">
                  أهلًا {state.name.split(" ")[0]}، كيف أقدر أساعدك؟
                </h3>
                <p className="my-4 text-sm text-muted-foreground">خطوتك المالية تبدأ بكلمة.</p>
                <div className="mx-auto mt-7 flex max-w-xl flex-wrap justify-center gap-2">
                  {[
                    "كم باقي بحسابي؟",
                    "حوّلي 500 ريال إلى محمد",
                    "سددي فاتورة الكهرباء",
                    "أبغى سيارة بـ120 ألف",
                    "كم أقدر أدخر؟",
                  ].map((prompt) => (
                    <Button key={prompt} variant="outline" size="sm" onClick={() => send(prompt)}>
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <Message from={m.role} key={m.id}>
                <MessageContent>
                  {m.parts.map((p, i) => (
                    <MessageResponse key={i}>{p.text}</MessageResponse>
                  ))}
                </MessageContent>
                {m.tool && (
                  <Tool defaultOpen={false}>
                    <ToolHeader
                      type="tool-banking"
                      title="استدعاء أداة مصرفية"
                      state="output-available"
                    />
                    <ToolContent>
                      <p className="text-xs text-muted-foreground">
                        {m.tool} · تمت قراءة البيانات التجريبية من الحساب. الإجراءات المالية تحتاج
                        تأكيدًا مستقلًا.
                      </p>
                    </ToolContent>
                  </Tool>
                )}
              </Message>
            ))}
            {status === "submitted" && <Shimmer>جارٍ فهم طلبك…</Shimmer>}
            {isTransfer && matches.length > 0 && status === "ready" && (
              <div className="space-y-2">
                {matches.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-border p-3"
                  >
                    <div>
                      <p className="text-sm">{b.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {b.bank} · ****{b.last} · {b.nickname}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      disabled={amount <= 0}
                      onClick={() =>
                        act({ kind: "prepare", operation: "transfer", amount, destination: b.id })
                      }
                    >
                      اختيار ومراجعة
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {status === "ready" &&
              /فاتور|كهرباء/.test(lastUser) &&
              state.bills
                .filter((b) => !b.paid && (/كهرباء/.test(lastUser) ? b.id === "electric" : true))
                .map((b) => (
                  <Button
                    key={b.id}
                    variant="outline"
                    onClick={() => act({ kind: "prepare", operation: "bill", destination: b.id })}
                  >
                    مراجعة دفع {b.name}
                  </Button>
                ))}
            {status === "ready" && /سيار|تمويل|شقة/.test(lastUser) && (
              <Button asChild variant="outline">
                <Link to="/financing">
                  خيارات التمويل والتقييم
                  <ArrowUpLeft />
                </Link>
              </Button>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>
        <PromptInput className="chat-composer" onSubmit={({ text: value }) => send(value)}>
          <PromptInputTextarea
            ref={ref}
            placeholder="اكتبي طلبك…"
            value={text}
            maxLength={3000}
            onChange={(e) => setText(e.target.value)}
          />
          <PromptInputFooter>
            <Button
              variant="ghost"
              size="icon"
              aria-label={listening ? "إيقاف الاستماع" : "إدخال صوتي"}
              onClick={voice}
              className={listening ? "text-destructive" : ""}
            >
              <Mic />
            </Button>
            <span className="mr-1 text-[10px] text-muted-foreground">
              {listening ? "أستمع لك…" : "جميع العمليات تجريبية"}
            </span>
            <PromptInputSubmit
              className="mr-auto"
              status={status}
              disabled={!text.trim() && status !== "streaming"}
              onStop={() => abort.current?.abort()}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </>
  );
}
