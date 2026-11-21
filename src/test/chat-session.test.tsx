import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChatSessionProvider, useChatSession } from "@/components/banking/chat-session";
import { withoutConversation } from "@/lib/banking/chat-session";
import { initialState } from "@/lib/banking/state";
const message = { id: "session-message", role: "user" as const, parts: [{ type: "text" as const, text: "Current session" }] };
let current: ReturnType<typeof useChatSession> | undefined;
function Observer() { current = useChatSession(); return null; }
beforeEach(() => { sessionStorage.clear(); current = undefined; });
afterEach(cleanup);
describe("temporary chat lifecycle", () => {
  it("preserves messages and financing answers across page remounts within the same session", async () => {
    const first = render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    act(() => { current?.setMessages([message]); current?.setIntake((previous) => ({ ...previous, stage: "bank", answers: { ...previous.answers, salary: 15000 } })); });
    await waitFor(() => expect(current?.messages).toHaveLength(1));
    first.unmount();
    render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    await waitFor(() => expect(current?.messages[0]?.id).toBe("session-message"));
    expect(current?.intake.answers.salary).toBe(15000);
    expect(current?.intake.stage).toBe("bank");
  });
  it("does not restore an old session and removes its conversation state", async () => {
    const first = render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    act(() => current?.setMessages([message]));
    first.unmount();
    render(<ChatSessionProvider sessionId="two" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    await waitFor(() => expect(sessionStorage.getItem("alinma-chat-one-A")).toBeNull());
    expect(current?.messages).toEqual([]);
    expect(current?.intake.stage).toBe("idle");
  });
  it("switching quick services pauses financing without erasing answers or conversation", async () => {
    render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    act(() => {
      current?.setMessages([message]);
      current?.setIntake((previous) => ({ ...previous, stage: "bank", answers: { ...previous.answers, salary: 15000 }, paused: true }));
    });
    await waitFor(() => expect(current?.intake.paused).toBe(true));
    expect(current?.intake.answers.salary).toBe(15000);
    expect(current?.messages[0]?.id).toBe("session-message");
    act(() => current?.setIntake((previous) => ({ ...previous, paused: false })));
    expect(current?.intake.stage).toBe("bank");
    expect(current?.intake.answers.salary).toBe(15000);
  });
  it("strips all account conversations without modifying banking records", () => {
    const state = structuredClone(initialState);
    state.messages = [message];
    const sanitized = withoutConversation(state);
    expect(sanitized.messages).toEqual([]);
    expect(sanitized.transactions).toEqual(state.transactions);
    expect(sanitized.balance).toBe(24580.75);
    expect(state.messages).toHaveLength(1);
  });
});