import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatSessionProvider, useChatSession } from "@/components/banking/chat-session";
import { useFinancingIntake } from "@/components/banking/financing-intake";
import { defaultProfile } from "@/lib/banking/engine";
import { categoryIndicators, draftFromPreAssessment, parseSalaryBasis } from "@/lib/banking/pre-assessment";
import type { ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
const draft = { profile: defaultProfile, productId: "personal-1", purpose: "", contract: "", land: false, property: "", calculated: false, chosenMonths: null };
vi.mock("@/components/banking/financing-flow", () => ({ useFinancingFlow: () => ({ draft, setDraft: vi.fn() }) }));
afterEach(cleanup);
const wrapper = ({ children }: { children: ReactNode }) => <ChatSessionProvider sessionId="test" customer="A" delivery={[]}>{children}</ChatSessionProvider>;
describe("category-first financing intake", () => {
  it("explicit cancellation closes guided financing without deleting its answers or the independent draft", () => {
    const { result } = renderHook(() => ({ flow: useFinancingIntake(), session: useChatSession() }), { wrapper });
    act(() => result.current.session.setIntake((previous) => ({ ...previous, stage: "salary", categoryId: "personal" })));
    act(() => result.current.flow.answer("18000 قبل التأمينات"));
    act(() => result.current.flow.cancel());
    expect(result.current.flow.active).toBe(false);
    expect(result.current.session.intake.answers.salary).toBe(18000);
    expect(result.current.session.intake.stage).toBe("closed");
    expect(draft.productId).toBe("personal-1");
  });
  it("does not infer a category or subproduct from the detailed draft or initial product", () => {
    const { result } = renderHook(() => ({ flow: useFinancingIntake("estate-3"), session: useChatSession() }), { wrapper });
    act(() => result.current.flow.start("طلب تمويل", "estate-3"));
    expect(result.current.session.intake.stage).toBe("category");
    expect(result.current.session.intake.categoryId).toBeNull();
    expect(result.current.session.intake.productId).toBe("");
  });
  for (const categoryId of ["personal", "estate", "auto"] as const) {
    it(`${categoryId} collects answers without selecting or pricing a subproduct`, () => {
      const { result } = renderHook(() => ({ flow: useFinancingIntake(), session: useChatSession() }), { wrapper });
      act(() => result.current.session.setIntake((previous) => ({ ...previous, categoryId, stage: "salary" })));
      act(() => result.current.flow.answer("18000 قبل التأمينات"));
      expect(result.current.session.intake.stage).toBe("bank");
      act(() => result.current.flow.answer("1000"));
      act(() => result.current.flow.answer("100000"));
      if (categoryId !== "auto") act(() => result.current.flow.answer("48"));
      expect(result.current.session.intake.stage).toBe("result");
      expect(result.current.session.intake.productId).toBe("");
      expect(result.current.session.intake.answers).toEqual({ salary: 18000, bankInstallments: 1000, amount: 100000, months: categoryId === "auto" ? null : 48 });
    });
  }
  it("clarifies an unspecified salary basis rather than assuming gross", () => {
    const { result } = renderHook(() => ({ flow: useFinancingIntake(), session: useChatSession() }), { wrapper });
    act(() => result.current.session.setIntake((previous) => ({ ...previous, categoryId: "personal", stage: "salary" })));
    act(() => result.current.flow.answer("15000"));
    expect(result.current.session.intake.stage).toBe("salaryBasis");
    expect(result.current.session.intake.salaryBasis).toBeNull();
    act(() => result.current.flow.answer("بعد التأمينات"));
    expect(result.current.session.intake.salaryBasis).toBe("net");
    expect(result.current.session.intake.stage).toBe("bank");
  });
  it("preserves net salary without inventing gross salary or a category installment", () => {
    const answers = { salary: 15000, bankInstallments: 1000, amount: 90000, months: null };
    expect(parseSalaryBasis("15000 بعد التأمينات")).toBe("net");
    expect(categoryIndicators(answers, "net").dbr).toBeNull();
    expect(categoryIndicators(answers, "gross").dbr).toBeCloseTo(1000 / 15000 * 100);
    const prefilled = draftFromPreAssessment(draft, answers, "auto-1", "net");
    expect(prefilled.profile.net).toBe(15000);
    expect(Number.isNaN(prefilled.profile.gross)).toBe(true);
    expect(prefilled.profile.requestedInstallment).toBeNull();
    expect(prefilled.productId).toBe("auto-1");
    expect(prefilled.prefilled).toEqual(["net", "bank", "amount"]);
  });
});