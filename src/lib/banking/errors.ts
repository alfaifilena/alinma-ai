export const bankingErrors = {
  insufficientBalance:
    "نعتذر، لا يمكن إتمام عملية التحويل لعدم توفر رصيد كافٍ في الحساب المحدد. يُرجى التحقق من الرصيد والمحاولة بمبلغ أقل.",
  invalidAmount: "يُرجى إدخال مبلغ صالح أكبر من صفر، وبحد أقصى منزلتين عشريتين.",
  invalidAccount: "يُرجى اختيار حسابين مختلفين وصالحين للتحويل.",
  beneficiary: "تعذر العثور على المستفيد. يُرجى اختيار مستفيد محفوظ والتحقق من بياناته.",
  paidBill: "تم سداد هذه الفاتورة بالفعل، ولا يمكن دفعها مرة أخرى.",
  bill: "تعذر دفع الفاتورة. يُرجى التحقق من مبلغها وحالتها وإعادة مراجعتها.",
  expired: "انتهت صلاحية التأكيد. يُرجى مراجعة العملية وتجديد التأكيد.",
  conflict:
    "تغيّر الحساب خلال العملية. لم تُنفذ العملية الجديدة. يُرجى التحقق من الرصيد المحدّث وإعادة المراجعة.",
  unavailable: "تعذر إتمام العملية حاليًا. يُرجى التحقق من حالة الحساب والمحاولة مجددًا.",
  savingsMissing:
    "لا تتوفر معلومات مكتملة عن المصاريف والالتزامات. يُرجى استكمالها قبل حساب فرصة الادخار.",
  savingsLimit:
    "المبلغ يتجاوز الفائض المتوقع بعد حجز المصاريف والالتزامات والمستحقات ومبلغ الأمان.",
  card: "تغيّرت حالة البطاقة. يُرجى مراجعة حالتها وتجديد التأكيد.",
} as const;

export function bankingErrorMessage(error: unknown) {
  // Only application-authored Arabic messages are safe to display; validation,
  // transport and database diagnostics must never leak into the conversation.
  if (
    error instanceof Error &&
    /^[\u0600-\u06ff]/.test(error.message) &&
    !/[A-Za-z{}\[\]]/.test(error.message)
  )
    return error.message;
  return bankingErrors.unavailable;
}
