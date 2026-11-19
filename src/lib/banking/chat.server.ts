import { streamResponse, GatewayError, type ResponsesInputItem } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { getDemoSession, saveDemo, toolRead } from "./service.server";
import type { BankMessage } from "./state";
export async function bankingChat(request: Request) {
  const { text } = z
    .object({ text: z.string().trim().min(1).max(3000) })
    .parse(await request.json());
  const session = await getDemoSession();
  if (session.role !== "customer")
    return Response.json({ error: "المحادثة متاحة للعميلة فقط" }, { status: 403 });
  const state = session.state;
  state.messages.push({ id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] });
  await saveDemo(session, state);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        const input: ResponsesInputItem[] = state.messages.map((m) =>
          m.role === "assistant"
            ? {
                role: "assistant",
                content: m.parts.map((p) => ({ type: "output_text" as const, text: p.text })),
              }
            : { role: "user", content: m.parts.map((p) => p.text).join("\n") },
        );
        let answer = "";
        let tool = "";
        let completed = false;
        for (let step = 0; step < 4; step++) {
          const events = await streamResponse(
            {
              model: "openai/gpt-6-astra",
              instructions: `أنت المساعد الذكي، مساعد سعودي في تجربة مصرفية افتراضية وليس منتجًا رسميًا. تحدث بالعربية السعودية بإيجاز. لا تذكر أنواع الوكلاء أو أسماء الأدوات أو التفاصيل التقنية. استخدم الأدوات للحقائق والأرقام ولا تحسب من عندك. جميع الأموال والقرارات تجريبية والعملة ريال سعودي. الأدوات للقراءة فقط لكن واجهة التطبيق تنفذ التحويلات التجريبية بعد التأكيد البصري وتحفظ الأرصدة والسجل. رسائل إيصالات العمليات ذات المراجع التالية أضافها النظام بعد نجاح الحفظ وليست ادعاءات من نموذج المحادثة: ${JSON.stringify(state.executed)}. لا تنكر صحة الإيصالات المحفوظة؛ تحقق من getTransactions عند الحاجة. لا تدع نجاح أي عملية لم يسجلها النظام. عند التحويل ابحث بالاسم فقط دون كلمات الطلب أو المبلغ، وأعد البحث بالاسم الأول عند عدم التطابق، واعرض كل الحسابات المتطابقة ليختار العميل. استخدم getAccounts دائمًا للسؤال عن الرصيد الحالي ولا تستخدم رقمًا تاريخيًا من المحادثة. قارِن منتجات التمويل بمدة العميل نفسها وأحل للتقييم والتأكيد؛ لا تمنح موافقة ائتمانية. لا تتجاوز التأكيد أو صلاحيات التجربة.`,
              input,
              tools: [
                {
                  type: "function",
                  name: "banking_read",
                  description:
                    "قراءة حسابات أو مستفيدين أو فواتير أو منتجات أو تقييم مالي محسوب حتميًا",
                  strict: true,
                  parameters: {
                    type: "object",
                    properties: {
                      operation: {
                        type: "string",
                        enum: [
                          "getAccounts",
                          "getTransactions",
                          "searchBeneficiaries",
                          "getBills",
                          "getCards",
                          "getFinancingCatalog",
                          "calculateAffordability",
                          "getApplications",
                          "calculateSavingsOpportunity",
                          "detectPaymentShortfall",
                        ],
                      },
                      query: { type: "string" },
                    },
                    required: ["operation", "query"],
                    additionalProperties: false,
                  },
                },
              ],
            },
            { signal: request.signal },
          );
          let called = false;
          for await (const event of events) {
            if (event.type === "response.output_text.delta") {
              answer += event.delta;
              send({ type: "delta", text: event.delta });
            }
            if (event.type === "response.output_item.done" && event.item.type === "function_call") {
              called = true;
              const args = z
                .object({ operation: z.string(), query: z.string() })
                .parse(JSON.parse(event.item.arguments));
              const output = await toolRead(args.operation, { query: args.query }, state);
              tool = args.operation;
              send({ type: "tool", name: tool });
              input.push(event.item);
              input.push({
                type: "function_call_output",
                call_id: event.item.call_id,
                output: JSON.stringify(output),
              });
            }
            if (event.type === "response.completed") completed = true;
          }
          if (!called) break;
        }
        if (!completed) throw new Error("لم تكتمل إجابة المساعد");
        const fresh = await getDemoSession();
        const message: BankMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          parts: [
            { type: "text", text: answer || "يمكنك متابعة العملية من الخدمات المصرفية أدناه." },
          ],
          ...(tool ? { tool } : {}),
        };
        fresh.state.messages.push(message);
        await saveDemo(fresh, fresh.state);
        send({ type: "done", message });
      } catch (error) {
        const reason =
          error instanceof GatewayError
            ? "تعذر الاتصال بالمساعد حاليًا. يمكنك إتمام الخدمات التجريبية من صفحاتها، أو المحاولة من جديد."
            : "تعذر إكمال الرد. احتفظنا برسالتك ويمكنك المحاولة مجددًا.";
        send({ type: "error", text: reason });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
