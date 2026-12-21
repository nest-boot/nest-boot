import { createFileRoute } from "@tanstack/react-router";
import { siteUrl } from "../lib/site-url.js";
import { getOrderedSections, getPageMarkdownUrl } from "../lib/source.js";

export const Route = createFileRoute("/llms.txt")({
  server: { handlers: { GET } },
});

async function GET() {
  const sections = getOrderedSections("en");
  const fullUrl = new URL("/llms-full.txt", siteUrl).toString();

  const lines: string[] = [
    "# Nest Boot",
    "",
    "> Nest Boot v8 targets NestJS 12 and Node.js 24.21+ with native ESM. For new Nest Express applications, use Vite with @nest-boot/vite for development and builds. Run the compiled server and optional CLI with Node.js. Add @nest-boot/tanstack-start for a React frontend. The guides also cover MikroORM, PostgreSQL RLS, GraphQL Yoga, Better Auth, CASL, BullMQ, Mastra and ESLint.",
    "",
    `- [Full Documentation Corpus](${fullUrl}): Single-file Markdown bundle of every Nest Boot v8 guide and package reference.`,
    "- Official AI Agent Skills: `npx skills add https://github.com/nest-boot/nest-boot --agent universal --copy -y`",
  ];

  for (const section of sections) {
    lines.push("", `## ${section.title}`, "");
    for (const page of section.pages) {
      const mdUrl = getPageMarkdownUrl(page);
      const desc = page.data.description ? `: ${page.data.description}` : "";
      lines.push(`- [${page.data.title}](${mdUrl})${desc}`);
    }
  }

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
