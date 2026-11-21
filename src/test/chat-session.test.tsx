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
  it("discards messages and unfinished financing when leaving and reopening the same chat", async () => {
    const first = render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    act(() => { current?.setMessages([message]); current?.setIntake((previous) => ({ ...previous, stage: "bank", answers: { ...previous.answers, salary: 15000 } })); });
    await waitFor(() => expect(current?.messages).toHaveLength(1));
    first.unmount();
    render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    expect(current?.messages).toEqual([]);
    expect(current?.intake.answers.salary).toBeNull();
    expect(current?.intake.stage).toBe("idle");
    expect(current?.intake.lines).toEqual([]);
    expect(current?.intake.productId).toBe("");
    expect(Object.keys(sessionStorage).filter((key) => key.startsWith("alinma-chat-"))).toEqual([]);
  });
  it("never restores legacy storage and removes only stored chat, not financing drafts", () => {
    sessionStorage.setItem("alinma-chat-one-A", JSON.stringify({ messages: [message] }));
    localStorage.setItem("alinma-chat-one-A", JSON.stringify({ messages: [message] }));
    sessionStorage.setItem("financing-draft", "saved financing");
    render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    expect(current?.messages).toEqual([]);
    expect(sessionStorage.getItem("alinma-chat-one-A")).toBeNull();
    expect(localStorage.getItem("alinma-chat-one-A")).toBeNull();
    expect(sessionStorage.getItem("financing-draft")).toBe("saved financing");
  });
  it("ignores late asynchronous setters and prior deliveries after reopening or changing customers", () => {
    const first = render(<ChatSessionProvider sessionId="one" customer="A" delivery={[]}><Observer /></ChatSessionProvider>);
    const previous = current;
    first.unmount();
    render(<ChatSessionProvider sessionId="one" customer="B" delivery={[message]}><Observer /></ChatSessionProvider>);
    act(() => {
      previous?.setMessages([message]);
      previous?.setIntake((intake) => ({ ...intake, stage: "salary" }));
    });
    expect(previous?.isCurrent()).toBe(false);
    expect(current?.messages).toEqual([]);
    expect(current?.intake.stage).toBe("idle");
  });
  it("accepts new operation messages only while the assistant is open", () => {
    const view = render(<ChatSessionProvider sessionId="one" customer="A" active={false} delivery={[]}><Observer /></ChatSessionProvider>);
    view.rerender(<ChatSessionProvider sessionId="one" customer="A" active={false} delivery={[message]}><Observer /></ChatSessionProvider>);
    expect(current?.messages).toEqual([]);
    view.unmount();
    const opened = render(<ChatSessionProvider sessionId="one" customer="A" delivery={[message]}><Observer /></ChatSessionProvider>);
    const fresh = { ...message, id: "new-confirmation" };
    opened.rerender(<ChatSessionProvider sessionId="one" customer="A" delivery={[message, fresh]}><Observer /></ChatSessionProvider>);
    expect(current?.messages.map((item) => item.id)).toEqual(["new-confirmation"]);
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