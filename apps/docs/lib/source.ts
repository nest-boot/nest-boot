import { docs } from "fumadocs-mdx:collections/server";
import type { Folder, Node } from "fumadocs-core/page-tree";
import { type InferPageType, loader } from "fumadocs-core/source";
import { lucideIconsPlugin } from "fumadocs-core/source/lucide-icons";
import { i18n } from "@/lib/i18n";
import { siteUrl } from "@/lib/site-url";

export const source = loader({
  i18n,
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
  plugins: [lucideIconsPlugin()],
});

export type DocsPageType = InferPageType<typeof source>;

export interface DocsSection {
  title: string;
  pages: DocsPageType[];
}

export function getPageImage(page: DocsPageType) {
  const locale = page.locale ?? i18n.defaultLanguage;
  const segments = [...page.slugs, "image.webp"];

  return {
    locale,
    segments,
    url: `/og/${locale}/docs/${segments.join("/")}`,
  };
}

export function getPageMarkdownPath(page: DocsPageType): string {
  const locale = page.locale ?? i18n.defaultLanguage;
  if (page.slugs.length === 0) {
    return `/${locale}/docs.mdx`;
  }
  return `/${locale}/docs/${page.slugs.join("/")}.mdx`;
}

export function getPageMarkdownUrl(page: DocsPageType): string {
  return new URL(getPageMarkdownPath(page), siteUrl).toString();
}

export async function getLLMText(page: DocsPageType): Promise<string> {
  const processed = await page.data.getText("processed");
  const headerLines = [
    `# ${page.data.title}`,
    "",
    `Source: ${getPageMarkdownUrl(page)}`,
  ];

  if (page.data.description) {
    headerLines.push("", `> ${page.data.description}`);
  }

  return `${headerLines.join("\n")}\n\n${processed.trim()}`;
}

export function getOrderedSections(
  locale: string = i18n.defaultLanguage,
): DocsSection[] {
  const pages = source.getPages(locale);
  const byUrl = new Map(pages.map((page) => [page.url, page]));
  const visited = new Set<string>();
  const sections: DocsSection[] = [];
  let currentSection: DocsSection = {
    title: locale === "zh-Hans" ? "概览" : "Overview",
    pages: [],
  };

  const pushPage = (url: string) => {
    if (visited.has(url)) return;
    const page = byUrl.get(url);
    if (!page) return;
    visited.add(url);
    currentSection.pages.push(page);
  };

  const walkFolder = (folder: Folder) => {
    if (folder.index) {
      pushPage(folder.index.url);
    }
    walkNodes(folder.children);
  };

  const walkNodes = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.type === "separator") {
        if (currentSection.pages.length > 0) {
          sections.push(currentSection);
        }
        currentSection = {
          title:
            typeof node.name === "string" && node.name.trim().length > 0
              ? node.name.trim()
              : locale === "zh-Hans"
                ? "文档"
                : "Documentation",
          pages: [],
        };
      } else if (node.type === "page" && !node.external) {
        pushPage(node.url);
      } else if (node.type === "folder") {
        walkFolder(node);
      }
    }
  };

  walkNodes(source.getPageTree(locale).children);

  for (const page of pages) {
    if (!visited.has(page.url)) {
      currentSection.pages.push(page);
    }
  }

  if (currentSection.pages.length > 0) {
    sections.push(currentSection);
  }

  return sections;
}
