import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import parser from "@typescript-eslint/parser";
import { type ESLint, ESLint as ESLintClass } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import { rules } from "./rules/index.js";

describe("@nest-boot/eslint public plugin API", () => {
  it("exports a standard ESLint plugin with meta, rules, and recommended config", () => {
    const asPlugin: ESLint.Plugin = nestBoot;
    expect(asPlugin).toBe(nestBoot);
    expect(nestBoot.rules).toBe(rules);
    expect(nestBoot.meta).toMatchObject({
      name: "eslint-plugin-nest-boot",
      namespace: "nest-boot",
    });
    expect(typeof nestBoot.meta.version).toBe("string");
    expect(Object.keys(nestBoot.rules).sort()).toEqual([
      "database-entity-property-config-from-types",
      "database-entity-property-datetime-precision",
      "database-entity-property-definite-assignment",
      "database-entity-property-no-spread",
      "database-entity-property-opt",
      "database-no-entity-construction",
      "database-no-filters",
      "database-no-raw-sql",
      "database-no-redundant-module-import",
      "database-no-repository-lookup",
      "database-no-session-context-mutation",
      "database-prefer-repository",
      "database-prefer-unit-of-work",
      "database-repository-definition",
      "dependency-injection-parameter-name",
      "enum-member-naming",
      "graphql-field-config-from-types",
      "graphql-field-definite-assignment",
      "graphql-no-direct-nestjs-import",
      "graphql-require-describe-enum-type",
      "graphql-require-description",
      "logger-no-direct-nestjs-import",
      "queue-processor-name",
      "queue-require-module-import",
      "test-layout",
    ]);
    expect(Object.keys(nestBoot.configs)).toEqual(["recommended"]);
    expect(nestBoot.configs.recommended).toHaveLength(3);

    const [recommendedEntry, tsTestEntry, jsTestLayoutEntry] =
      nestBoot.configs.recommended;
    expect(recommendedEntry.name).toBe("@nest-boot/eslint/recommended");
    expect(recommendedEntry.files).toEqual(["**/*.{ts,mts,cts,tsx}"]);
    expect(recommendedEntry.languageOptions).toBeUndefined();
    expect(recommendedEntry.plugins).toEqual({ "nest-boot": nestBoot });
    expect(recommendedEntry.rules).toEqual({
      "nest-boot/database-entity-property-config-from-types": "error",
      "nest-boot/database-entity-property-datetime-precision": "error",
      "nest-boot/database-entity-property-definite-assignment": "error",
      "nest-boot/database-entity-property-no-spread": "error",
      "nest-boot/database-entity-property-opt": "error",
      "nest-boot/database-no-entity-construction": "error",
      "nest-boot/database-no-filters": "error",
      "nest-boot/database-no-raw-sql": "error",
      "nest-boot/database-no-redundant-module-import": "error",
      "nest-boot/database-no-repository-lookup": "error",
      "nest-boot/database-no-session-context-mutation": "error",
      "nest-boot/database-prefer-repository": "error",
      "nest-boot/database-prefer-unit-of-work": "error",
      "nest-boot/database-repository-definition": "error",
      "nest-boot/dependency-injection-parameter-name": [
        "error",
        {
          aliases: {
            EntityManager: "em",
            MikroORM: "orm",
          },
        },
      ],
      "nest-boot/enum-member-naming": "error",
      "nest-boot/graphql-field-config-from-types": "error",
      "nest-boot/graphql-field-definite-assignment": "error",
      "nest-boot/graphql-no-direct-nestjs-import": "error",
      "nest-boot/graphql-require-describe-enum-type": "error",
      "nest-boot/graphql-require-description": "error",
      "nest-boot/queue-processor-name": "error",
      "nest-boot/queue-require-module-import": "error",
      "nest-boot/test-layout": "error",
    });

    expect(tsTestEntry.name).toBe(
      "@nest-boot/eslint/recommended/typescript-tests",
    );
    expect(tsTestEntry.files).toEqual([
      "**/test/**/*.{ts,tsx,mts,cts}",
      "**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts}",
    ]);
    expect(tsTestEntry.languageOptions).toBeUndefined();
    expect(tsTestEntry.plugins).toEqual({ "nest-boot": nestBoot });
    expect(tsTestEntry.rules).toEqual({
      "nest-boot/database-no-entity-construction": "off",
      "nest-boot/database-no-filters": "off",
      "nest-boot/database-no-raw-sql": "off",
      "nest-boot/database-prefer-unit-of-work": "off",
      "nest-boot/graphql-require-describe-enum-type": "off",
      "nest-boot/graphql-require-description": "off",
    });

    expect(jsTestLayoutEntry.name).toBe(
      "@nest-boot/eslint/recommended/javascript-test-layout",
    );
    expect(jsTestLayoutEntry.files).toEqual(["**/*.{js,jsx,mjs,cjs}"]);
    expect(jsTestLayoutEntry.languageOptions).toBeUndefined();
    expect(jsTestLayoutEntry.plugins).toEqual({ "nest-boot": nestBoot });
    expect(jsTestLayoutEntry.rules).toEqual({
      "nest-boot/test-layout": "error",
    });
  });

  it("limits the BullMQ enum exception to the annotated declaration", async () => {
    const eslint = new ESLintClass({
      overrideConfigFile: true,
      overrideConfig: {
        files: ["**/*.ts"],
        languageOptions: { parser },
        plugins: { "nest-boot": nestBoot },
        rules: { "nest-boot/enum-member-naming": "error" },
      },
    });
    const [result] = await eslint.lintText(
      `/* eslint-disable nest-boot/enum-member-naming -- Preserve BullMQ tokens. */
       enum JobStatus { WAITING_CHILDREN = "waiting-children" }
       /* eslint-enable nest-boot/enum-member-naming */
       enum State { READY = "ready" }`,
      { filePath: "src/status.enum.ts" },
    );
    expect(result?.messages).toMatchObject([
      {
        ruleId: "nest-boot/enum-member-naming",
        messageId: "invalidValue",
        line: 4,
      },
    ]);
  });

  it("enforces nest-boot/test-layout for JSX tests and misnamed JS test modules alongside base", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "nest-boot-rec-js-"));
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

      const eslint = new ESLintClass({
        cwd,
        overrideConfigFile: true,
        overrideConfig: [...base, ...nestBoot.configs.recommended],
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
