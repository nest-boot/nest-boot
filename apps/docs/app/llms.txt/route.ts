import { siteUrl } from "@/lib/site-url";
import { getOrderedSections, getPageMarkdownUrl } from "@/lib/source";

export const revalidate = false;

export async function GET() {
  const sections = getOrderedSections("en");
  const fullUrl = new URL("/llms-full.txt", siteUrl).toString();

  const lines: string[] = [
    "# Nest Boot",
    "",
    "> Nest Boot v8 is a modular framework for building production NestJS 12 applications on Node.js 24+ and native ESM, integrating MikroORM 7.2 with PostgreSQL Row-Level Security (RLS), Apollo Server 5 GraphQL with leaky-bucket complexity rate limiting, Better Auth + multi-workspace tenancy + three-tier API keys + CASL authorization, BullMQ 6 typed queues, Mastra AI agents, and ESLint architectural guardrails.",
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
