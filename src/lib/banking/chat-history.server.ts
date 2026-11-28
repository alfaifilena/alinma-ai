import type { BankMessage } from "./state";

type ChatScope = { session: string; customer: string; conversation: string };
const encoder = new TextEncoder();

/** Authenticate replies without storing conversation text on the server. */
export async function chatHistoryAuthority(secret: string, scope: ChatScope) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"],
  );
  const payload = (message: BankMessage) => encoder.encode(JSON.stringify([
    "banking-chat-v1", scope.session, scope.customer, scope.conversation,
    message.id, message.role, message.parts, message.tool ?? null,
  ]));
  return {
    async sign(message: BankMessage): Promise<BankMessage> {
      if (message.role !== "assistant") throw new Error("Only assistant replies can be signed");
      const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, payload(message)));
      return { ...message, signature: Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("") };
    },
    async verify(messages: BankMessage[]): Promise<boolean> {
      for (const message of messages) {
        if (message.role === "user") continue;
        if (!message.signature || !/^[a-f0-9]{64}$/.test(message.signature)) return false;
        const bytes = Uint8Array.from(message.signature.match(/.{2}/g) ?? [], (byte) => parseInt(byte, 16));
        if (!await crypto.subtle.verify("HMAC", key, bytes, payload(message))) return false;
      }
      return true;
    },
  };
}