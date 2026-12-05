import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ESLint } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import recommended from "./recommended.js";

describe("@nest-boot/eslint/recommended", () => {
  const createTempDir = () => mkdtempSync(join(tmpdir(), "nest-boot-rec-"));

  it("ignores build output and coverage reports at the project root", async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: recommended,
    });

    expect(await eslint.isPathIgnored("dist/nested/index.js")).toBe(true);
    expect(await eslint.isPathIgnored("coverage/lcov-report/index.js")).toBe(
      true,
    );
    expect(await eslint.isPathIgnored("src/coverage/index.ts")).toBe(false);
  });

  it("inherits @nest-boot/eslint/base and appends JS test-layout and nestBoot.configs.recommended", () => {
    expect(recommended.slice(0, base.length)).toEqual(base);

    const jsTestLayoutEntry = recommended.find(
      ({ name }) =>
        name === "@nest-boot/eslint/recommended/javascript-test-layout",
    );
    expect(jsTestLayoutEntry?.files).toEqual(["**/*.{js,jsx,mjs,cjs}"]);
    expect(jsTestLayoutEntry?.rules).toEqual({
      "nest-boot/test-layout": "error",
    });

    const domainEntry = recommended.find(
      ({ name }) => name === "@nest-boot/eslint/recommended",
    );
    expect(domainEntry).toEqual(nestBoot.configs.recommended[0]);
  });

  it("enforces nest-boot/test-layout for JSX tests and misnamed JS test modules in the full recommended preset", async () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "src/view.jsx"),
        "export function View() { return <div />; }\n",
      );
      writeFileSync(
        join(cwd, "src/view.spec.jsx"),
        "import { View } from './view.jsx';\nexport const view = [<div />, View];\n",
      );
      writeFileSync(
        join(cwd, "src/orphan.spec.jsx"),
        "export const view = <div />;\n",
      );
      writeFileSync(
        join(cwd, "src/misnamed.mjs"),
        'import { describe } from "vitest";\ndescribe("x", () => {});\n',
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: recommended,
      });

      const [validResult, orphanResult, misnamedResult] =
        await eslint.lintFiles([
          join(cwd, "src/view.spec.jsx"),
          join(cwd, "src/orphan.spec.jsx"),
          join(cwd, "src/misnamed.mjs"),
        ]);

      expect(validResult?.messages).toEqual([]);
      expect(orphanResult?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "missingUnitImplementation",
        }),
      ]);
      expect(misnamedResult?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "missingSpecSuffix",
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
