import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { i18n } from "@/lib/i18n";

export const gitConfig = {
  user: "nest-boot",
  repo: "nest-boot",
  branch: "main",
};

export function baseOptions(locale: string): BaseLayoutProps {
  const isZh = locale === "zh-Hans";

  return {
    i18n: {
      defaultLanguage: i18n.defaultLanguage,
      languages: i18n.languages,
    },
    nav: {
      title: "Nest Boot",
      url: `/${locale}`,
    },
    links: [
      {
        text: isZh ? "文档" : "Docs",
        url: `/${locale}/docs`,
        active: "nested-url",
      },
      {
        text: "Agent Skills",
        url: `/${locale}/docs/agent-skills`,
      },
      {
        text: "llms.txt",
        url: "/llms.txt",
        external: true,
      },
    ],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
