export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} | الإنماء الذكي` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | الإنماء الذكي` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
