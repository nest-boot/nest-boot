import { getLLMText, source } from "@/lib/source";
import { notFound } from "next/navigation";

export const revalidate = false;

export async function GET(
  _req: Request,
  { params }: RouteContext<"/llms.mdx/[lang]/[[...slug]]">,
) {
  const { lang, slug } = await params;
  const normalizedSlug =
    slug && slug.at(-1) === "index" ? slug.slice(0, -1) : slug;
  const page = source.getPage(normalizedSlug, lang);
  if (!page) notFound();

  return new Response(await getLLMText(page), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}

export function generateStaticParams() {
  const baseParams = source.generateParams();
  const indexAliases = baseParams
    .filter((entry) => !entry.slug || entry.slug.length === 0)
    .map((entry) => ({ lang: entry.lang, slug: ["index"] }));

  return [...baseParams, ...indexAliases];
}
