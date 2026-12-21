import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { globSync } from "node:fs";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";

let origin: string;

const server = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
after(() => {
  server.kill();
});

before(
  async () => {
    for await (const line of createInterface({ input: server.stdout })) {
      const url = line.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (url) {
        origin = url[0];
        return;
      }
    }
    assert.fail("Build the docs before testing the production server");
  },
  { timeout: 15000 },
);

async function get(path: string, type: string) {
  const response = await fetch(origin + path);
  assert.equal(response.status, 200, path);
  assert.ok(response.headers.get("content-type")?.includes(type), path);
  return response;
}

test("browser redirects respect language preferences and preserve the query", async () => {
  for (const [path, language, expected] of [
    ["/", "en-US", "/en"],
    ["/docs", "zh-CN,en;q=0.7", "/zh-Hans/docs"],
    [
      "/docs/auth?mode=full",
      "en;q=0.5,zh-Hans",
      "/zh-Hans/docs/auth?mode=full",
    ],
  ]) {
    const response = await fetch(origin + path, {
      redirect: "manual",
      headers: { "accept-language": language },
    });
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), expected);
  }
});

test("every localized guide has HTML, Markdown and a social image", async () => {
  const xml = await (await get("/sitemap.xml", "xml")).text();
  const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(
    (match) => new URL(match[1]).pathname,
  );
  const robots = await (await get("/robots.txt", "text/plain")).text();
  assert.ok(robots.includes("/sitemap.xml"));
  for (const home of ["/en", "/zh-Hans"]) {
    assert.ok(paths.includes(home));
    const html = await (await get(home, "text/html")).text();
    assert.ok(html.includes(`href="${home}/docs"`), home);
  }
  const guides = paths.filter((path) => path.includes("/docs"));
  assert.equal(new Set(guides).size, globSync("content/docs/**/*.mdx").length);
  const index = await (await get("/llms.txt", "text/markdown")).text();
  const corpus = await (await get("/llms-full.txt", "text/markdown")).text();
  for (const path of guides) {
    const html = await (await get(path, "text/html")).text();
    assert.ok(html.includes(`lang="${path.split("/")[1]}"`), path);
    const imagePath = `/og${path}/image.webp`;
    assert.ok(html.includes(imagePath), path);
    const image = await get(imagePath, "image/webp");
    assert.equal(
      Buffer.from(await image.arrayBuffer()).toString("ascii", 8, 12),
      "WEBP",
      path,
    );
    const markdown = await (await get(path + ".mdx", "text/markdown")).text();
    assert.ok(markdown.includes(path + ".mdx"), path);
    if (path.startsWith("/en/")) {
      const alias = await get(path.slice(3) + ".mdx", "text/markdown");
      assert.equal(await alias.text(), markdown, path);
      assert.ok(index.includes(path + ".mdx"), path);
      assert.ok(corpus.includes(markdown), path);
    }
  }
});

test("legacy Markdown aliases and missing pages", async () => {
  const md = await (
    await get("/zh-Hans/docs/auth.mdx", "text/markdown")
  ).text();
  for (const path of [
    "/zh-Hans/docs/auth/index.mdx",
    "/llms.mdx/zh-Hans/auth",
  ]) {
    assert.equal(await (await get(path, "text/markdown")).text(), md, path);
  }
  for (const path of [
    "/unknown/docs",
    "/en/docs/missing",
    "/en/docs/missing.mdx",
  ]) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
});

test("search finds guides in the requested language", async () => {
  for (const [locale, query, slug] of [
    ["en", "Registry", "metrics"],
    ["zh-Hans", "数据库", "database"],
  ]) {
    const response = await get(
      "/api/search?" + new URLSearchParams({ locale, query }),
      "application/json",
    );
    const matches: { url: string }[] = await response.json();
    assert.ok(
      matches.some(({ url }) => url === `/${locale}/docs/${slug}`),
      query,
    );
  }
});
