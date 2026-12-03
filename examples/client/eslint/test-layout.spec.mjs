import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Linter } from "eslint";
import { describe, expect, it } from "vitest";
import rule from "./test-layout.mjs";

const testConfig = [
  {
    files: ["**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.{js,jsx,mjs,cjs}"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "client-test-layout": { rules: { "file-layout": rule } } },
    rules: { "client-test-layout/file-layout": "error" },
  },
];

describe("client test-layout rule", () => {
  const createTempDir = () => mkdtempSync(join(tmpdir(), "client-layout-"));

  it("accepts co-located unit specs, test/integration, test/e2e, and Playwright e2e specs", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src/components"), { recursive: true });
      mkdirSync(join(cwd, "eslint"), { recursive: true });
      mkdirSync(join(cwd, "test/integration"), { recursive: true });
      mkdirSync(join(cwd, "e2e"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(join(cwd, "src/components/button.jsx"), "export default null;");
      writeFileSync(join(cwd, "eslint/card-structure.mjs"), "export default {};");

      const linter = new Linter({ cwd });
      for (const relPath of [
        "src/components/button.spec.jsx",
        "eslint/card-structure.spec.mjs",
        "test/integration/form.spec.jsx",
        "e2e/auth.spec.mjs",
      ]) {
        expect(
          linter.verify("export const ok = true;", testConfig, {
            filename: join(cwd, relPath),
          }),
          relPath,
        ).toEqual([]);
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it.each([
    ["test/root.spec.jsx", "testDirectory"],
    ["test/root.spec-d.js", "typeTestDirectory"],
    ["src/orphan.spec.jsx", "missingUnitImplementation"],
    ["src/orphan.spec-d.js", "missingTypeTestImplementation"],
    ["src/foo.test.jsx", "testSuffix"],
    ["e2e/auth.test.mjs", "testSuffix"],
    ["e2e/auth.spec-d.js", "missingTypeTestImplementation"],
    ["test/e2e/foo.e2e-spec.mjs", "e2eSpecSuffix"],
    ["src/foo.test-d.js", "typeTestSuffix"],
    ["src/foo.type-test.js", "typeTestSuffix"],
  ])("rejects %s with %s", (relPath, messageId) => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      mkdirSync(join(cwd, "test/e2e"), { recursive: true });
      mkdirSync(join(cwd, "e2e"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");

      const linter = new Linter({ cwd });
      expect(
        linter.verify("export const x = 1;", testConfig, {
          filename: join(cwd, relPath),
        }),
      ).toEqual([
        expect.objectContaining({
          ruleId: "client-test-layout/file-layout",
          messageId,
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
