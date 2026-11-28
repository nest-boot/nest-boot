import type { Linter } from "eslint";
import eslintPlugin from "eslint-plugin-eslint-plugin";

import base from "./base.js";
import nestBoot from "./index.js";

const ruleFiles = ["**/src/rules/*.ts"];

/**
 * Shared ESLint flat configuration preset for ESLint plugin packages.
 */
const config: Linter.Config[] = [
  ...base,
  ...nestBoot.configs.recommended,
  {
    ...eslintPlugin.configs.recommended,
    name: "@nest-boot/eslint/eslint-plugin/eslint-rules",
    files: ruleFiles,
  },
  {
    name: "@nest-boot/eslint/eslint-plugin/eslint-rule-documentation",
    files: ruleFiles,
    ignores: ["**/*.spec.ts", "**/*.spec-d.ts", "**/src/rules/index.ts"],
    rules: {
      "eslint-plugin/require-meta-docs-description": "error",
      "eslint-plugin/require-meta-docs-recommended": "error",
    },
  },
];

export default config;
