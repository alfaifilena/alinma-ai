import { products } from "./catalog";

export function hasPreviousAppPage(index: number | undefined) {
  return typeof index === "number" && Number.isInteger(index) && index > 0;
}

export function parentPage(pathname: string) {
  if (pathname === "/financing/results") return { to: "/assessment" } as const;
  if (pathname.startsWith("/financing/product/")) {
    const product = products.find((item) => item.id === pathname.split("/").at(-1));
    if (product) {
      return {
        to: "/financing/category/$categoryId",
        params: { categoryId: product.category },
      } as const;
    }
    return { to: "/financing" } as const;
  }
  if (pathname === "/assessment" || pathname.startsWith("/financing/category/")) {
    return { to: "/financing" } as const;
  }
  if (pathname === "/transactions") return { to: "/transfers" } as const;
  return { to: "/" } as const;
}