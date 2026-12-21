import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";
import Negotiator from "negotiator";
import { i18n } from "./lib/i18n.js";
import { getLLMText, source } from "./lib/source.js";

const docsMiddleware = createMiddleware().server(async ({ request, next }) => {
  const { pathname, search } = new URL(request.url);
  const path = pathname.replace(/\/$/, "");
  // Handle Markdown before the docs splat and before browser language negotiation.
  const markdown =
    path.match(/^\/(?:([^/]+)\/)?docs(?:\/(.+))?\.mdx$/) ??
    path.match(/^\/llms\.mdx\/([^/]+)(?:\/(.+))?$/);
  if (markdown) {
    const [, lang = i18n.defaultLanguage, slug] = markdown;
    const parts = slug?.split("/");
    if (parts?.at(-1) === "index") parts.pop();
    const page =
      i18n.languages.some((value) => value === lang) &&
      source.getPage(parts, lang);
    if (!page) return new Response(null, { status: 404 });
    return new Response(await getLLMText(page), {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    });
  }
  if (path === "" || path === "/docs" || path.startsWith("/docs/")) {
    const headers = {
      "accept-language": request.headers.get("accept-language") ?? "*",
    };
    const preferred = new Negotiator({ headers }).language([
      ...i18n.languages,
      "zh",
    ]);
    const locale =
      preferred === "zh" ? "zh-Hans" : (preferred ?? i18n.defaultLanguage);
    return new Response(null, {
      status: 307,
      headers: {
        Location: `/${locale}${path}${search}`,
        Vary: "Accept-Language",
      },
    });
  }
  return next();
});

const csrfMiddleware = createCsrfMiddleware({
  filter: ({ handlerType }) => handlerType === "serverFn",
});
export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware, docsMiddleware],
}));
