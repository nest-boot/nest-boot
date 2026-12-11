import type { Linter } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import {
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
        [`${namespace}/to-one-relation-reference`]: "error",
      },
    },
    {
      name: `@nest-boot/eslint/${preset}/entry-persistence`,
      files: entrySources,
      rules: {
        "no-restricted-imports": entryRestrictedDatabaseImportsRule,
        "no-restricted-syntax": ["error", dynamicEntryDatabaseImport],
        [preset === "app"
          ? "app-structure/reexported-dependencies"
          : "library-structure/layer-dependencies"]: "error",
      },
    },
  ];
}
