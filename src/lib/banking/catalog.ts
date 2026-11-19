export const categories = [
  {
    id: "personal",
    name: "التمويل الشخصي",
    description: "خيارات مرنة لأهدافك وتطلعاتك",
    icon: "personal",
    url: "https://www.alinma.com/ar/retail/financing/personal-finance",
  },
  {
    id: "estate",
    name: "التمويل العقاري",
    description: "خطوتك الأولى نحو منزل أحلامك",
    icon: "estate",
    url: "https://www.alinma.com/ar/retail/financing/alinma-real-estate-financing",
  },
  {
    id: "auto",
    name: "التمويل التأجيري للسيارات",
    description: "سيارتك الجديدة، بالطريقة الأنسب لك",
    icon: "auto",
    url: "https://alinma.com/retail/financing/auto-lease",
  },
] as const;
const names = {
  personal: [
    "التمويل الشخصي",
    "إعادة التمويل الشخصي",
    "تمويل الدخل الإضافي",
    "تأجيل الأقساط للتمويل الشخصي",
    "التمويل الشخصي بدون تحويل الراتب",
    "تمويل شخصي لأصحاب التخصصات المهنية",
    "سداد مديونية التمويل الشخصي بدون تحويل راتب",
    "سداد مديونية التمويل الشخصي",
    "التمويل الإضافي المرن",
  ],
  estate: [
    "منتج البناء الذاتي",
    "منتج إعادة التمويل العقاري",
    "شراء وحدة جاهزة",
    "أرض وبناء",
    "منتج أرض وقرض",
    "شراء وحدة تحت الإنشاء (البيع على الخارطة)",
    "تمويل بضمان رهن العقار",
  ],
  auto: [
    "برنامج التمويل التأجيري للسيارات (شهري)",
    "برنامج التمويل التأجيري للسيارات بنظام الدفعتين",
    "برنامج التنازل لعميل آخر بالتمويل التأجيري للسيارات",
    "برنامج إعادة تمويل دفعة التملك الأخيرة",
    "التمويل التأجيري للسيارات الكهربائية (شهري)",
    "التمويل التأجيري للسيارات الكهربائية (50/50)",
  ],
};
export const products = categories.flatMap((c) =>
  names[c.id].map((name, i) => ({
    id: `${c.id}-${i + 1}`,
    name,
    category: c.id,
    description: c.description,
    url:
      c.id === "personal" && i === 8
        ? "https://www.alinma.com/Retail/Financing/Personal-Finance/Flexible-Additional-Finance"
        : c.url,
    verification:
      c.id === "personal" && i < 8
        ? "أسماء الفئة متحققة من الصفحة الرسمية"
        : "يُرجى التحقق من التوفر الحالي",
    calculator: c.id === "auto" ? (i === 1 || i === 5 ? "two-payment" : "leasing") : "amortization",
    existing: /إعادة|سداد|تأجيل|التنازل/.test(name),
    deferral: /تأجيل/.test(name),
    transfer: /التنازل/.test(name),
  })),
);
export type Product = (typeof products)[number];
