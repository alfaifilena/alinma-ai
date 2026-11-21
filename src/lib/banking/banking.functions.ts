import { createServerFn } from "@tanstack/react-start";
import { actionSchema, getDemoSession, perform } from "./service.server";
export const getBankState = createServerFn({ method: "GET" }).handler(async () => {
  const s = await getDemoSession();
  return { ...s.state, demoRole: s.role, chatSessionId: s.chatSessionId };
});
export const bankingAction = createServerFn({ method: "POST" })
  .inputValidator((input) => actionSchema.parse(input))
  .handler(async ({ data }) => perform(data));
