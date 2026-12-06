import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ESLint } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import recommended from "./recommended.js";

describe("@nest-boot/eslint/recommended", () => {
  const createTempDir = () => mkdtempSync(join(tmpdir(), "nest-boot-rec-"));

  it("inherits @nest-boot/eslint/base and appends JS test-layout and nestBoot.configs.recommended in order", () => {
    expect(recommended).toEqual([
      ...base,
      {
        name: "@nest-boot/eslint/recommended/javascript-test-layout",
        files: ["**/*.{js,jsx,mjs,cjs}"],
        plugins: {
          "nest-boot": nestBoot,
        },
        rules: {
          "nest-boot/test-layout": "error",
        },
      },
      ...nestBoot.configs.recommended,
    ]);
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
