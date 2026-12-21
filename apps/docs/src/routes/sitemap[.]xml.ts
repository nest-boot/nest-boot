import { createFileRoute } from "@tanstack/react-router";
import { i18n } from "../lib/i18n.js";
import { siteUrl } from "../lib/site-url.js";
import { source } from "../lib/source.js";

export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET } },
});

function GET() {
  const urls = [
    ...i18n.languages.map((lang) => entry(`/${lang}`, 1)),
    ...source
      .getPages()
      .map((page) => entry(page.url, page.slugs.length === 0 ? 0.9 : 0.7)),
  ];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}

function entry(path: string, priority: number) {
  const url = new URL(path, siteUrl).href.replaceAll("&", "&amp;");
  return `<url><loc>${url}</loc><changefreq>weekly</changefreq><priority>${priority}</priority></url>`;
}
