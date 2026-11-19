import { createFileRoute } from "@tanstack/react-router";
import { bankingChat } from "@/lib/banking/chat.server";
export const Route = createFileRoute("/api/public/banking-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin)
          return new Response("Forbidden", { status: 403 });
        return bankingChat(request);
      },
    },
  },
});
