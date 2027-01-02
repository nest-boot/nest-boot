import type { Linter } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import {
  directConnectionQuery,
  dynamicEntryDatabaseImport,
  entryRestrictedDatabaseImportsRule,
} from "./structure/persistence-imports.js";
import { entryFiles, mastraFiles } from "./structure/role-directories.js";

/**
 * Composes the private rules shared by both Nest Boot source presets.
 * @param preset - Source layout and existing structure plugin namespace.
 * @returns Flat configuration entries for that layout.
 */
export function createCommonConfig(preset: "app" | "library"): Linter.Config[] {
  const root = preset === "app" ? "src/app" : "src";
  const namespace = `${preset}-structure`;
  const entrySources = [`${root}/${entryFiles}`, `${root}/${mastraFiles}`];
  return [
    ...base,
    ...nestBoot.configs.recommended,
    {
      name: `@nest-boot/eslint/${preset}/config-env`,
      files: ["src/**/*.{ts,tsx,mts,cts}"],
      ignores: [
        "**/test/**/*.{ts,tsx,mts,cts}",
        "**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts}",
      ],
      rules: {
        "no-restricted-properties": [
          "error",
          {
            object: "process",
            property: "env",
            message:
              "Direct process.env access bypasses ConfigService's lazy .env loading. For reads, use injected ConfigService, standalone ConfigService.get() or ConfigService.getOrThrow(), or already resolved module options; for writes, pass an explicit option instead of mutating the process environment.",
          },
        ],
      },
    },
    {
      name: `@nest-boot/eslint/${preset}/input-filenames`,
      files: [`${root}/**/*.inputs.ts`],
      rules: {
        "check-file/filename-blocklist": [
          "error",
          { "**/*.inputs.ts": "*.input.ts" },
        ],
      },
    },
    {
      name: `@nest-boot/eslint/${preset}/runtime-imports`,
      files: [`${root}/**/*.ts`],
      ignores: [
        "**/*.spec.ts",
        "**/*.spec-d.ts",
        ...(preset === "library" ? ["**/*.d.ts"] : []),
      ],
      settings: { "import-x/extensions": [".ts", ".js", ".mjs", ".cjs"] },
      rules: { [`${namespace}/no-runtime-cycle`]: "error" },
    },
    {
      name: `@nest-boot/eslint/${preset}/entities`,
      files: [`${root}/**/*.entity.ts`],
      rules: {
        [`${namespace}/entity-base-class`]: "error",
      },
    },
    {
      name: `@nest-boot/eslint/${preset}/persisted-models`,
      files: [`${root}/**/*.{entity,embeddable}.ts`],
      rules: {
        [`${namespace}/to-one-relation-reference`]: "error",
      },
    },
    {
      name: `@nest-boot/eslint/${preset}/entry-persistence`,
      files: entrySources,
      rules: {
        "no-restricted-imports": entryRestrictedDatabaseImportsRule,
        "no-restricted-syntax": [
          "error",
          directConnectionQuery,
          dynamicEntryDatabaseImport,
        ],
        [preset === "app"
          ? "app-structure/reexported-dependencies"
          : "library-structure/layer-dependencies"]: "error",
      },
    },
  ];
}
