import { defineConfig, globalIgnores } from "@eslint/config-helpers";
import js from "@eslint/js";
import type { ESLint, Linter } from "eslint";
import prettierConfig from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tsEslint from "typescript-eslint";

import nestBoot from "./index.js";
import { testFileLayout } from "./structure/test-file-layout.js";

const typescriptFiles = ["**/*.{ts,tsx,mts,cts}"];

/** TypeScript tests and their fixtures share the same conventions in all presets. */
const typescriptTestFiles = [
  "**/test/**/*.{ts,tsx,mts,cts}",
  "**/*.{spec,spec-d}.{ts,tsx,mts,cts}",
];

const jsxTestLayoutFiles = [
  "**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.jsx",
];

const testLayoutFiles = [
  "**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
];

const testLayoutPlugin: ESLint.Plugin = {
  rules: {
    "file-layout": testFileLayout,
  } as unknown as NonNullable<ESLint.Plugin["rules"]>,
};

/**
 * Shared recommended ESLint flat configuration preset with JavaScript, TypeScript,
 * JSDoc, import sorting, Prettier, test-layout conventions, and Nest Boot domain rules.
 */
const recommended: Linter.Config[] = defineConfig([
  globalIgnores(
    ["dist/", "coverage/"],
    "@nest-boot/eslint/recommended/ignores",
  ),

  js.configs.recommended,

  {
    name: "@nest-boot/eslint/recommended/typescript-rules",
    files: typescriptFiles,
    extends: [
      ...(tsEslint.configs.strictTypeChecked as Linter.Config[]),
      ...(tsEslint.configs.stylisticTypeChecked as Linter.Config[]),
      jsdoc.configs["flat/recommended-typescript-error"],
    ],
  },

  prettierConfig,

  {
    name: "@nest-boot/eslint/recommended/base",
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      curly: ["error", "all"],
      "no-void": "off",
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
    },
  },
  {
    name: "@nest-boot/eslint/recommended/typescript",
    files: typescriptFiles,
    languageOptions: {
      parserOptions: { projectService: true },
    },
    rules: {
      "@typescript-eslint/no-unused-expressions": "off",
      "@typescript-eslint/no-empty-function": [
        "error",
        { allow: ["constructors"] },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-extraneous-class": "off",
      "@typescript-eslint/no-misused-spread": "off",
      "@typescript-eslint/no-unnecessary-condition": "off",
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/restrict-plus-operands": "error",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowAny: false,
          allowArray: false,
          allowBoolean: false,
          allowNever: false,
          allowNullish: false,
          allowNumber: true,
          allowRegExp: false,
        },
      ],
      "@typescript-eslint/return-await": ["error", "always"],
    },
  },
  {
    name: "@nest-boot/eslint/recommended/typescript-tests",
    files: typescriptTestFiles,
    rules: {
      // Vitest mocks can simulate async methods and be passed to assertions.
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/unbound-method": "off",
    },
  },
  {
    name: "@nest-boot/eslint/recommended/jsx-tests",
    files: jsxTestLayoutFiles,
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
  },
  {
    name: "@nest-boot/eslint/recommended/test-layout",
    files: testLayoutFiles,
    plugins: {
      "test-layout": testLayoutPlugin,
    },
    rules: {
      "test-layout/file-layout": "error",
    },
  },

  ...nestBoot.configs.recommended,
]);

export default recommended;
