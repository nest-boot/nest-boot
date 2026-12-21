import { createFileRoute } from "@tanstack/react-router";
import { siteUrl } from "../lib/site-url.js";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(`User-agent: *
Allow: /

Host: ${siteUrl.origin}
Sitemap: ${new URL("/sitemap.xml", siteUrl)}
`),
    },
  },
});
