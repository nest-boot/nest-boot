import { getLLMText, getOrderedSections } from "@/lib/source";

export const revalidate = false;

export async function GET() {
  const sections = getOrderedSections("en");
  const pages = sections.flatMap((section) => section.pages);
  const rendered = await Promise.all(pages.map(getLLMText));

  return new Response(`${rendered.join("\n\n---\n\n")}\n`, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
