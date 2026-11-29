import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useChatTransfer } from "@/components/banking/chat-transfer";
import { Button } from "@/components/ui/button";
import { initialState } from "@/lib/banking/state";

const mutation = vi.hoisted(() => vi.fn());
vi.mock("@/components/banking/provider", () => ({
  useBank: () => ({ state: initialState, act: mutation, busy: false }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function Journey({ notice, text = "حول 500 إلى نورة العتيبي" }: { notice: (text: string) => void; text?: string }) {
  const flow = useChatTransfer(notice);
  return (
    <>
      <Button onClick={() => flow.start(text)}>ابدأ</Button>
      {flow.card}
    </>
  );
}
describe("deterministic contextual transfer guidance", () => {
  it("collects an explicit account before preparing 500 SAR and never confirms from suggestions", async () => {
    mutation.mockResolvedValue(initialState);
    const view = render(<Journey notice={vi.fn()} />);
    fireEvent.click(view.getByRole("button", { name: "ابدأ" }));
    expect(mutation).not.toHaveBeenCalled();
    expect(view.queryByRole("button", { name: "اختيار المستفيد" })).toBeNull();
    const review = view.getByRole("button", { name: "مراجعة التحويل" });
    expect(review).toBeDisabled();
    fireEvent.click(view.getByRole("button", { name: "اختيار الحساب — الجاري" }));
    expect(mutation).not.toHaveBeenCalled();
    fireEvent.click(review);
    await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
    expect(mutation.mock.calls[0]?.[0]).toEqual({
      kind: "prepare",
      operation: "transfer",
      source: "current",
      destination: "demo-B",
      amount: 500,
      initiated_from: "chat",
    });
  });
  it("explicit cancellation closes guided controls without making a banking mutation", () => {
    const view = render(<Journey notice={vi.fn()} />);
    fireEvent.click(view.getByRole("button", { name: "ابدأ" }));
    fireEvent.click(view.getByRole("button", { name: /^إلغاء$/ }));
    expect(mutation).not.toHaveBeenCalled();
    expect(view.queryByRole("button", { name: "مراجعة التحويل" })).toBeNull();
  });
  it("requires a choice among Muhammad accounts and prepares only the chosen account", async () => {
    mutation.mockResolvedValue(initialState);
    const view = render(<Journey notice={vi.fn()} text="حوّل 500 ريال لمحمد" />);
    fireEvent.click(view.getByRole("button", { name: "ابدأ" }));
    expect(view.queryByRole("button", { name: /نورة|سارة/ })).toBeNull();
    expect(view.getAllByRole("button", { name: /محمد/ })).toHaveLength(3);
    expect(view.getByRole("button", { name: "مراجعة التحويل" })).toBeDisabled();
    fireEvent.click(view.getByRole("button", { name: /محمد أحمد.*7359/ }));
    fireEvent.click(view.getByRole("button", { name: "اختيار الحساب — الجاري" }));
    fireEvent.click(view.getByRole("button", { name: "مراجعة التحويل" }));
    await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
    expect(mutation.mock.calls[0]?.[0]).toMatchObject({ kind: "prepare", destination: "b2", amount: 500 });
  });
  it("allows a different search after no match without mutating beneficiaries", () => {
    const view = render(<Journey notice={vi.fn()} text="حوّل 500 ريال لعبدالرحمن سعيد" />);
    fireEvent.click(view.getByRole("button", { name: "ابدأ" }));
    expect(view.queryByRole("button", { name: /محمد/ })).toBeNull();
    expect(view.getByRole("button", { name: "إضافة مستفيد" })).toBeEnabled();
    fireEvent.click(view.getByRole("button", { name: "البحث باسم آخر" }));
    fireEvent.change(view.getByRole("textbox", { name: "البحث عن المستفيد" }), { target: { value: "محمد أحمد" } });
    expect(view.getAllByRole("button", { name: /محمد/ })).toHaveLength(2);
    fireEvent.click(view.getByRole("button", { name: /^إلغاء$/ }));
    expect(mutation).not.toHaveBeenCalled();
  });
});
