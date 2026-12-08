import { defineConfig, globalIgnores } from "@eslint/config-helpers";
import js from "@eslint/js";
import type { Linter } from "eslint";
import prettierConfig from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import tsEslint from "typescript-eslint";

const typescriptFiles = ["**/*.{ts,tsx,mts,cts}"];

/** TypeScript tests and their fixtures share relaxed mock assertions across presets. */
const typescriptTestFiles = [
  "**/test/**/*.{ts,tsx,mts,cts}",
  "**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts}",
];

/** Tests and fixtures across TypeScript and JavaScript allow larger suites. */
const testFiles = [
  "**/test/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
  "**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
];

/**
 * Shared generic ESLint flat configuration preset with JavaScript, TypeScript,
 * JSX, JSDoc, import sorting, Prettier, and line-count rules, without Nest Boot domain rules.
 */
const base: Linter.Config[] = defineConfig([
  globalIgnores(["dist/", "coverage/"], "@nest-boot/eslint/base/ignores"),

  js.configs.recommended,

  {
    name: "@nest-boot/eslint/base/typescript-rules",
    files: typescriptFiles,
    extends: [
      ...(tsEslint.configs.strictTypeChecked as Linter.Config[]),
      ...(tsEslint.configs.stylisticTypeChecked as Linter.Config[]),
      jsdoc.configs["flat/recommended-typescript-error"],
    ],
  },

  prettierConfig,

  {
    name: "@nest-boot/eslint/base",
    plugins: {
      "simple-import-sort": simpleImportSort,
    },
    rules: {
      curly: ["error", "all"],
      "max-lines": [
        "error",
        {
          max: 500,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      "no-void": "off",
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
    },
  },
  {
    name: "@nest-boot/eslint/base/typescript",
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
    name: "@nest-boot/eslint/base/typescript-tests",
    files: typescriptTestFiles,
    rules: {
      // Vitest mocks can simulate async methods and be passed to assertions.
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/unbound-method": "off",
    },
  },
  {
    name: "@nest-boot/eslint/base/tests",
    files: testFiles,
    rules: {
      "max-lines": [
        "error",
        {
          max: 1000,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
    },
  },
  {
    name: "@nest-boot/eslint/base/jsx",
    files: ["**/*.jsx"],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
  },
]);

export default base;
