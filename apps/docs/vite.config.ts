import { globSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { i18n } from "./src/lib/i18n.js";

const routes: string[] = i18n.languages.map((lang) => `/${lang}`);
for (const file of globSync("**/*.mdx", { cwd: "content/docs" })) {
  const lang =
    i18n.languages.find((value) => file.endsWith(`.${value}.mdx`)) ??
    i18n.defaultLanguage;
  const slug = file
    .replaceAll("\\", "/")
    .replace(`.${lang}.mdx`, "")
    .replace(/\.mdx$/, "")
    .replace(/(^|\/)index$/, "");
  const path = `/${lang}/docs${slug ? "/" + slug : ""}`;
  routes.push(path, `/og${path}/image.webp`);
}

export default defineConfig({
  server: { port: 3000 },
  plugins: [
    fumadocsMdx(),
    tailwindcss(),
    tanstackStart({ router: { addExtensions: ".js" } }),
    nitro({
      vercel: { functions: { runtime: "nodejs24.x" } },
      prerender: { routes, failOnError: true, concurrency: 4 },
    }),
    react(),
  ],
});
