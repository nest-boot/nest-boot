import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import {
  DocsPage,
  DocsBody,
  DocsDescription,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/docs/page";
import mdx from "fumadocs-ui/mdx";
import { Suspense, use } from "react";
import { z } from "zod";
import { docsClient } from "../lib/content.js";
import { i18n } from "../lib/i18n.js";
import { gitConfig } from "../lib/layout.shared.js";
import { siteUrl } from "../lib/site-url.js";
import {
  getPageMarkdownPath,
  getPageMarkdownUrl,
  source,
} from "../lib/source.js";

const loadPage = createServerFn({ method: "GET" })
  .validator(
    z.object({ lang: z.enum(i18n.languages), _splat: z.string().optional() }),
  )
  .handler(({ data }) => {
    const page = source.getPage(data._splat?.split("/"), data.lang);
    if (!page) throw notFound();
    return {
      path: page.path,
      title: page.data.title,
      description: page.data.description,
      full: page.data.full,
      image: new URL(`/og${page.url}/image.webp`, siteUrl).href,
      markdownPath: getPageMarkdownPath(page),
      markdownUrl: getPageMarkdownUrl(page),
    };
  });

export const Route = createFileRoute("/$lang/docs/$")({
  loader: async ({ params }) => {
    const data = await loadPage({ data: params });
    await docsClient.getPage(data.path)?.preload();
    return data;
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: loaderData.title },
          { name: "description", content: loaderData.description },
          { property: "og:image", content: loaderData.image },
        ]
      : [],
  }),
  component: Page,
});

function Page() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}

function Content() {
  const { lang } = Route.useParams();
  const { path, title, description, full, markdownPath, markdownUrl } =
    Route.useLoaderData();
  const page = docsClient.getPage(path);
  if (!page) throw notFound();
  const { toc } = use(page.load());
  const MDX = page.body;
  const githubUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/apps/docs/content/docs/${path}`;
  return (
    <DocsPage toc={toc} full={full}>
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription className="mb-0">{description}</DocsDescription>
      <div className="flex flex-row gap-2 items-center border-b pb-4">
        <MarkdownCopyButton markdownUrl={markdownPath} />
        <ViewOptionsPopover
          markdownUrl={markdownPath}
          githubUrl={githubUrl}
          pageUrl={markdownUrl}
        />
      </div>
      <DocsBody>
        <MDX
          components={{
            ...mdx,
            a: ({ href, ...props }) => (
              <mdx.a
                {...props}
                href={href?.replace(/^\/docs(?=\/|[?#]|$)/, `/${lang}/docs`)}
              />
            ),
          }}
        />
      </DocsBody>
    </DocsPage>
  );
}
