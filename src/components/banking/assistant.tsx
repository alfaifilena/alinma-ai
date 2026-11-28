import { useState, useRef, useEffect } from "react";
import { useSearch } from "@tanstack/react-router";
import { Mic, LayoutGrid, ChevronUp } from "lucide-react";
import { ChatQuickActions, type ChatQuickAction } from "./chat-quick-actions";
import { useStickToBottomContext } from "use-stick-to-bottom";
import { useChatSession } from "./chat-session";
import { useFinancingIntake } from "./financing-intake";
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
import { useBank } from "./provider";
import { Heading } from "./shell";
import { beneficiaries, messageSchema, type BankMessage } from "@/lib/banking/state";
import { normalizeArabic } from "@/lib/banking/engine";
import { z } from "zod";
import { bankingErrorMessage, bankingErrors } from "@/lib/banking/errors";
import { parseAmount } from "@/lib/banking/pre-assessment";
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("tool"), name: z.string() }),
  z.object({ type: z.literal("done"), message: messageSchema }),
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
function ScrollAfterSend({ revision }: { revision: number }) {
  const { scrollToBottom } = useStickToBottomContext();
  useEffect(() => {
    if (revision) void scrollToBottom({ animation: "instant" });
  }, [revision, scrollToBottom]);
  return null;
}
export function Assistant() {
  const { state, refresh, act, busy } = useBank();
  const { messages, setMessages, sessionId, setIntake, isCurrent } = useChatSession();
  const [quickActionsOpen, setQuickActionsOpen] = useState<boolean | null>(null);
  const [scrollRevision, setScrollRevision] = useState(0);
  const layout = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"ready" | "submitted" | "streaming" | "error">("ready");
  const [listening, setListening] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const search = useSearch({ from: "/assistant" });
  const intake = useFinancingIntake(search.product);
  const started = useRef(false);
  useEffect(() => {
    if (search.flow === "financing" && !started.current && intake.stage === "idle") {
      started.current = true;
      intake.start(undefined, search.product);
    }
  }, [search.flow, search.product]);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    return () => {
      abort.current?.abort();
      if (recognition.current) {
        recognition.current.onresult = null;
        recognition.current.onerror = null;
        recognition.current.onend = null;
        recognition.current.stop();
      }
    };
  }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      if (!layout.current) return;
      const height = viewport?.height ?? window.innerHeight;
      const keyboard = height < window.innerHeight - 100;
      layout.current.closest(".bank-shell")?.setAttribute("data-chat-keyboard", String(keyboard));
      const reserve = window.innerWidth <= 640 && !keyboard ? 92 : 12;
      const top = layout.current.getBoundingClientRect().top;
      layout.current.style.setProperty(
        "--chat-height",
        `${Math.max(180, height - top - reserve)}px`,
      );
    };
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => {
      layout.current?.closest(".bank-shell")?.removeAttribute("data-chat-keyboard");
      viewport?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
    };
  }, []);
  async function send(value: string, fromQuickAction = false) {
    if (!value.trim() || status === "submitted" || status === "streaming") return;
    setQuickActionsOpen(false);
    setScrollRevision((previous) => previous + 1);
    if (intake.active && !fromQuickAction) {
      setText("");
      intake.answer(value);
      return;
    }
    if (
      !fromQuickAction &&
      /تمويل|سياره|شقه|قرض|بيت|عقار/.test(normalizeArabic(value).replace(/ة/g, "ه"))
    ) {
      setText("");
      intake.start(value);
      return;
    }
    const user: BankMessage = {
      id: crypto.randomUUID(),
      role: "user",
      parts: [{ type: "text", text: value }],
    };
    const id = crypto.randomUUID();
    setMessages((prev) => [...prev, user]);
    setText("");
    setStatus("submitted");
    ref.current?.focus({ preventScroll: true });
    abort.current = new AbortController();
    const controller = abort.current;
    const currentRequest = () => isCurrent() && !controller.signal.aborted;
    try {
      const response = await fetch("/api/public/banking-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Local notices stay visible, but only authenticated replies enter model history.
        body: JSON.stringify({ text: value, messages: messages.filter((message) => message.role === "user" || message.signature).slice(-100), sessionId }),
        signal: controller.signal,
      });
      if (!currentRequest()) return;
      if (!response.ok || !response.body) {
        if (response.status === 409) await refresh();
        throw new Error(
          response.status === 409
            ? "انتهت جلسة المحادثة. يرجى بدء محادثة جديدة."
            : "تعذر الاتصال بالمساعد",
        );
      }
      setMessages((prev) => [
        ...prev,
        { id, role: "assistant", parts: [{ type: "text", text: "" }] },
      ]);
      const reader = response.body.getReader();
      let buffer = "";
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (!currentRequest()) {
          await reader.cancel();
          return;
        }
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
          if (event.type === "done")
            setMessages((previous) =>
              previous.map((message) => (message.id === id ? event.message : message)),
            );
        }
      }
      if (!currentRequest()) return;
      await refresh();
      if (!currentRequest()) return;
      setStatus("ready");
    } catch (e) {
      if (!isCurrent()) return;
      if (e instanceof Error && e.name !== "AbortError") toast.error(bankingErrorMessage(e));
      setStatus("error");
    } finally {
      if (isCurrent()) ref.current?.focus({ preventScroll: true });
    }
  }
  function selectQuickAction(action: ChatQuickAction) {
    if (status === "submitted" || status === "streaming") return;
    setQuickActionsOpen(false);
    if (action.id === "financing") {
      setScrollRevision((previous) => previous + 1);
      setText("");
      if (intake.stage !== "idle" && intake.stage !== "closed") {
        setIntake((previous) => ({ ...previous, paused: false }));
      } else intake.start(action.prompt);
      return;
    }
    // A different service pauses intake without deleting answered financing fields.
    setIntake((previous) => ({ ...previous, paused: true }));
    void send(action.prompt, true);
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
  const amount = parseAmount(lastUser) ?? 0;
  const operationFailure = (message: string) => {
    if (!isCurrent()) return;
    setMessages((previous) => [
      ...previous,
      { id: crypto.randomUUID(), role: "assistant", parts: [{ type: "text", text: message }] },
    ]);
  };
  const matches = isTransfer
    ? beneficiaries.filter(
        (b) =>
          b.id !== `demo-${state.customer}` &&
          b.name.split(" ").some((n) => normalized.includes(normalizeArabic(n))),
      )
    : [];
  const emptyConversation = messages.length === 0 && intake.lines.length === 0;
  const showQuickActions = quickActionsOpen ?? emptyConversation;
  const responding = status === "submitted" || status === "streaming";
  return (
    <>
      <Heading title="المساعد الذكي" />
      <div className="chat-layout" ref={layout} data-services-open={showQuickActions}>
        <div className="chat-services">
          {emptyConversation && (
            <p className="chat-welcome">مرحبًا {state.name.split(" ")[0]}، كيف يمكنني مساعدتك؟</p>
          )}
          {showQuickActions ? (
            <>
              {!emptyConversation && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="chat-services-toggle"
                  aria-expanded="true"
                  onClick={() => setQuickActionsOpen(false)}
                >
                  <LayoutGrid />
                  الخدمات السريعة
                  <ChevronUp />
                </Button>
              )}
              <ChatQuickActions onAction={selectQuickAction} disabled={responding || busy} />
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="chat-services-toggle"
              aria-expanded="false"
              onClick={() => setQuickActionsOpen(true)}
            >
              <LayoutGrid />
              الخدمات السريعة
            </Button>
          )}
        </div>
        <Conversation className="min-h-0" initial="instant" resize="instant">
          <ScrollAfterSend revision={scrollRevision} />
          <ConversationContent className="gap-6 px-1">
            {messages.map((m) => (
              <Message from={m.role} key={m.id}>
                <MessageContent>
                  {m.parts.map((p, i) => (
                    <MessageResponse key={i}>{p.text}</MessageResponse>
                  ))}
                </MessageContent>
              </Message>
            ))}
            {status === "submitted" && <Shimmer>جارٍ فهم طلبك…</Shimmer>}
            {isTransfer && matches.length > 0 && status === "ready" && (
              <div className="space-y-2">
                {matches.length > 1 && (
                  <p>يوجد أكثر من مستفيد مطابق للاسم. يُرجى اختيار المستفيد المطلوب.</p>
                )}
                {amount <= 0 && (
                  <p role="alert" className="text-destructive">
                    {bankingErrors.invalidAmount}
                  </p>
                )}
                {amount > state.balance && (
                  <p role="alert" className="text-destructive">
                    {bankingErrors.insufficientBalance}
                  </p>
                )}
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
                      disabled={amount <= 0 || busy}
                      onClick={() => {
                        setScrollRevision((previous) => previous + 1);
                        void act(
                          {
                            kind: "prepare",
                            operation: "transfer",
                            amount,
                            destination: b.id,
                            initiated_from: "chat",
                          },
                          operationFailure,
                        );
                      }}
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
                    onClick={() =>
                      act(
                        {
                          kind: "prepare",
                          operation: "bill",
                          destination: b.id,
                          initiated_from: "chat",
                        },
                        operationFailure,
                      )
                    }
                  >
                    مراجعة دفع {b.name}
                  </Button>
                ))}
            {intake.lines.map((m) => (
              <Message from={m.role} key={m.id}>
                <MessageContent>
                  <MessageResponse>{m.text}</MessageResponse>
                </MessageContent>
              </Message>
            ))}
            {intake.card}
          </ConversationContent>
          <ConversationScrollButton
            aria-label="الانتقال إلى أحدث رسالة"
            title="الانتقال إلى أحدث رسالة"
          />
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
              type="button"
              variant="ghost"
              size="icon"
              aria-label={listening ? "إيقاف الاستماع" : "إدخال صوتي"}
              onClick={voice}
              className={listening ? "text-destructive" : ""}
            >
              <Mic />
            </Button>
            <span className="mr-1 text-[10px] text-muted-foreground">
              {listening ? "جارٍ الاستماع…" : ""}
            </span>
            <PromptInputSubmit
              aria-label={
                status === "streaming" || status === "submitted" ? "إيقاف الرد" : "إرسال الرسالة"
              }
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
