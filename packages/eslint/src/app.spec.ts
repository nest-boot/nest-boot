import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ESLint } from "eslint";

import app from "./app.js";
import structure from "./app-structure-config.js";
import recommended from "./recommended.js";

describe("@nest-boot/eslint/app", () => {
  it("inherits recommended with migration ignores and app structure configurations in order", () => {
    expect(app).toEqual([
      {
        ignores: [
          "src/database/migrations/**",
          "!src/database/migrations/**/",
          "!src/database/migrations/**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.*",
        ],
      },
      ...recommended,
      ...structure,
    ]);
  });

  it("ignores migration files while still enforcing test layout inside migrations/", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "nest-boot-app-"));
    try {
      mkdirSync(join(cwd, "src/database/migrations"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({ include: ["src/**/*.ts"] }),
      );
      writeFileSync(
        join(cwd, "src/database/migrations/Migration1.ts"),
        "const unused = 1;\n",
      );
      writeFileSync(
        join(cwd, "src/database/migrations/orphan.spec.ts"),
        "export const orphan = true;\n",
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      expect(
        await eslint.isPathIgnored("src/database/migrations/Migration1.ts"),
      ).toBe(true);
      expect(
        await eslint.isPathIgnored("src/database/migrations/orphan.spec.ts"),
      ).toBe(false);

      const [result] = await eslint.lintFiles(["."]);
      expect(result?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "missingUnitImplementation",
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
