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
function Journey({ notice }: { notice: (text: string) => void }) {
  const flow = useChatTransfer(notice);
  return (
    <>
      <Button onClick={() => flow.start("حول 500 إلى نورة العتيبي")}>ابدأ</Button>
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
    fireEvent.click(view.getByRole("button", { name: "اختيار المستفيد" }));
    fireEvent.click(view.getByRole("button", { name: /نورة العتيبي/ }));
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
});
