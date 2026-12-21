import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

export const gitConfig = {
  user: "nest-boot",
  repo: "nest-boot",
  branch: "main",
};

export function baseOptions(locale: string): BaseLayoutProps {
  const isZh = locale === "zh-Hans";

  return {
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
