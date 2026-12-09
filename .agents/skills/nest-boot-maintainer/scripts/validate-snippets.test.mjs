import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { validateRepositorySnippets } from "./validate-snippets.mjs";

/**
 * Creates an isolated temporary repository fixture for snippet validator tests.
 * @param {Record<string, string>} files - Map of repo-relative paths to file contents.
 * @returns {string} Temporary repo directory path.
 */
function createTempRepo(files) {
  const root = mkdtempSync(join(tmpdir(), "nest-boot-snippet-check-"));
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(root, relPath);
    mkdirSync(join(fullPath, ".."), { recursive: true });
    writeFileSync(fullPath, content, "utf8");
  }
  return root;
}

describe("validateRepositorySnippets", () => {
  it("passes valid TypeScript snippets, @nest-boot/* exports, and bilingual docs parity", async () => {
    const repo = createTempRepo({
      "packages/sample/package.json": JSON.stringify({
        name: "@nest-boot/sample",
        exports: {
          ".": {
            types: "./dist/index.d.ts",
            import: "./dist/index.js",
          },
        },
      }),
      "packages/sample/src/index.ts": [
        "export class SampleModule {}",
        "export interface SampleOptions { readonly enabled: boolean; }",
        "",
      ].join("\n"),
      ".agents/skills/sample-skill/SKILL.md": [
        "---",
        "name: sample-skill",
        "description: Sample skill.",
        "---",
        "",
        "1. Indented CommonMark list snippet:",
        "   ```ts",
        '   import { SampleModule, type SampleOptions } from "@nest-boot/sample";',
        '   import { helper } from "./helper.js";',
        "",
        "   const options: SampleOptions = { enabled: helper() };",
        "   export { options, SampleModule };",
        "   ```",
        "",
      ].join("\n"),
      "apps/docs/content/docs/meta.json": JSON.stringify({ pages: ["index"] }),
      "apps/docs/content/docs/meta.zh-Hans.json": JSON.stringify({
        pages: ["index"],
      }),
      "apps/docs/content/docs/index.mdx": [
        "---",
        'title: "Sample"',
        "---",
        "",
        "```ts",
        'import { SampleModule } from "@nest-boot/sample";',
        "export const mod = SampleModule;",
        "```",
        "",
      ].join("\n"),
      "apps/docs/content/docs/index.zh-Hans.mdx": [
        "---",
        'title: "示例"',
        "---",
        "",
        "```ts",
        'import { SampleModule } from "@nest-boot/sample";',
        "export const mod = SampleModule;",
        "```",
        "",
      ].join("\n"),
    });

    try {
      /** @type {string[]} */
      const errors = [];
      const summary = await validateRepositorySnippets(repo, errors);
      assert.deepEqual(errors, []);
      assert.equal(summary.snippetsChecked, 3);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("reports syntax errors, missing @nest-boot/* exports, missing .js extensions, logger anti-patterns, and missing zh-Hans docs", async () => {
    const repo = createTempRepo({
      "packages/sample/package.json": JSON.stringify({
        name: "@nest-boot/sample",
        exports: {
          ".": "./dist/index.js",
        },
      }),
      "packages/sample/src/index.ts": "export class SampleModule {}\n",
      ".agents/skills/sample-skill/SKILL.md": [
        "# Sample",
        "",
        "```ts",
        'import { MissingService } from "@nest-boot/sample";',
        'import DefaultThing from "@nest-boot/sample";',
        'import { Unknown } from "@nest-boot/nonexistent";',
        'import { Field } from "@nestjs/graphql";',
        'import { Logger } from "@nestjs/common";',
        'import { localHelper } from "./local-helper";',
        "",
        "function run(logger: Logger) {",
        '  logger.info("bad method");',
        '  logger.log({ orderId: "1" }, "reversed order");',
        "  return [MissingService, DefaultThing, Unknown, Field, localHelper];",
        "}",
        "```",
        "",
        "```ts",
        "const broken = {",
        "```",
        "",
        "```ts snippet-check=false",
        "const intentionallySkipped = ;",
        "```",
        "",
      ].join("\n"),
      ".agents/skills/sample-skill/notes/unclosed.md": [
        "# Unclosed",
        "",
        "```ts",
        "const dangling = 1;",
        "",
      ].join("\n"),
      "apps/docs/content/docs/guide.mdx": [
        "---",
        'title: "Guide"',
        "---",
        "",
      ].join("\n"),
    });

    try {
      /** @type {string[]} */
      const errors = [];
      await validateRepositorySnippets(repo, errors);
      const joined = errors.join("\n");

      assert.match(
        joined,
        /symbol "MissingService" is not exported from "@nest-boot\/sample"/,
      );
      assert.match(joined, /"@nest-boot\/sample" has no default export/);
      assert.match(
        joined,
        /unknown @nest-boot\/\* package or subpath "@nest-boot\/nonexistent"/,
      );
      assert.match(
        joined,
        /import GraphQL decorators and helpers from "@nest-boot\/graphql"/,
      );
      assert.match(
        joined,
        /import Logger from "@nest-boot\/logger" instead of "@nestjs\/common"/,
      );
      assert.match(
        joined,
        /import "\.\/local-helper" must include an explicit runtime extension/,
      );
      assert.match(joined, /\[logger-method\]/);
      assert.match(joined, /\[logger-argument-order\]/);
      assert.match(joined, /\[ts-syntax\]/);
      assert.match(
        joined,
        /notes\/unclosed\.md: unbalanced fenced code blocks/,
      );
      assert.match(
        joined,
        /missing matching zh-Hans translation page "guide\.zh-Hans\.mdx"/,
      );
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
