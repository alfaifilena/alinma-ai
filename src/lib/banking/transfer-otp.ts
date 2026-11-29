import type { BankState } from "./state";

export const OTP_TTL_MS = 120000;
export const OTP_MAX_ATTEMPTS = 5;
export const otpErrors = {
  required: "يرجى تأكيد التحويل وإدخال رمز التحقق أولًا.",
  incorrect: "رمز التحقق غير صحيح. يرجى المحاولة مجددًا.",
  expired: "انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.",
  attempts: "تم تجاوز عدد المحاولات. يرجى طلب رمز جديد.",
};
export function requiresTransferOtp(pending: BankState["pending"]) {
  return Boolean(pending && ["transfer", "internal", "save", "protect"].includes(pending.kind));
}
export function checkTransferOtp(
  pending: NonNullable<BankState["pending"]>,
  code: string | undefined,
  now: number,
) {
  const otp = pending.otp;
  if (!otp || !code) return otpErrors.required;
  if (now >= Date.parse(otp.expiresAt)) return otpErrors.expired;
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return otpErrors.attempts;
  if (code !== otp.code) return otpErrors.incorrect;
  return null;
}
