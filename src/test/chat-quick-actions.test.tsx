import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatQuickActions, chatQuickActions } from "@/components/banking/chat-quick-actions";
afterEach(cleanup);
describe("existing assistant service dispatch", () => {
  it.each(["transfer", "bill", "balance", "financing", "savings", "requests"] as const)("dispatches the %s service exactly once without executing a banking mutation", (id) => {
    const dispatch = vi.fn();
    const view = render(<ChatQuickActions onAction={dispatch} disabled={false} />);
    const index = chatQuickActions.findIndex((action) => action.id === id);
    const target = view.getAllByRole("button")[index];
    if (!target) throw new Error("Missing service control");
    fireEvent.click(target);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]?.[0]?.id).toBe(id);
  });
  it("does not dispatch a second service while a banking operation is busy", () => {
    const dispatch = vi.fn();
    const view = render(<ChatQuickActions onAction={dispatch} disabled={true} />);
    for (const button of view.getAllByRole("button")) fireEvent.click(button);
    expect(dispatch).not.toHaveBeenCalled();
  });
});