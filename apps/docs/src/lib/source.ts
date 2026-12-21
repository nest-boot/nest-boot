import type { Folder, Node } from "fumadocs-core/page-tree";
import { type InferPageType, loader } from "fumadocs-core/source";
import { lucideIconsPlugin } from "fumadocs-core/source/lucide-icons";
import { docs } from "./content.js";
import { i18n } from "./i18n.js";
import { siteUrl } from "./site-url.js";

export const source = loader(docs.toFumadocsSource(), {
  i18n,
  baseUrl: "/docs",
  plugins: [lucideIconsPlugin()],
});

export type DocsPageType = InferPageType<typeof source>;

export interface DocsSection {
  title: string;
  pages: DocsPageType[];
}

export function getPageMarkdownPath(page: DocsPageType): string {
  return `${page.url}.mdx`;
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
