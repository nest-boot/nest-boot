import { tanstackConfig } from "@tanstack/eslint-config";
import { plugin as shadcn } from "@shadcn/lint";
import { defineConfig } from "eslint/config";
import cardStructure from "./eslint/card-structure.mjs";
import testLayout from "./eslint/test-layout.mjs";

const tsParser = tanstackConfig.find((entry) => entry.languageOptions?.parser)
  ?.languageOptions?.parser;

const clientPlugin = {
  rules: {
    "test-layout": testLayout,
  },
};

export default defineConfig([
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      ".tanstack/**",
      ".output/**",
      "playwright-report/**",
      "test-results/**",
      "eslint.config.js",
      "prettier.config.js",
    ],
  },
  {
    files: [
      "**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.{ts,tsx,mts,cts}",
    ],
    ...(tsParser ? { languageOptions: { parser: tsParser } } : {}),
  },
  {
    files: ["**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.jsx"],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: [
      "**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
    ],
    plugins: {
      client: clientPlugin,
    },
    rules: {
      "client/test-layout": "error",
    },
  },
  {
    // Scope source ignores away from test-layout so tests in these folders are still checked.
    ignores: [
      "src/gql/**",
      "src/components/ui/**",
      "src/components/fabric-ui/**",
    ],
    extends: [
      ...tanstackConfig,
      {
        files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
        plugins: {
          client: clientPlugin,
        },
        rules: {
          "client/test-layout": "error",
        },
      },
      {
        files: ["**/*.{js,ts,tsx}"],
        languageOptions: {
          parserOptions: {
            project: "./tsconfig.json",
            tsconfigRootDir: import.meta.dirname,
          },
        },
      },
      {
        rules: {
          "@typescript-eslint/no-explicit-any": "off",
          "@typescript-eslint/no-unnecessary-condition": "off",
          "@typescript-eslint/naming-convention": "off",
          "no-shadow": "off",
        },
      },
      {
        files: ["src/**/*.{ts,tsx}"],
        plugins: { shadcn },
        settings: {
          shadcn: {
            // components.json discovers shadcn/ui and the theme; include Thread UI too.
            componentImports: ["^@/components/thread-ui(/|$)"],
          },
        },
        rules: {
          "shadcn/no-unknown-classes": "error",
          "shadcn/no-raw-colors": "error",
          "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
          "shadcn/no-inline-styles": "error",
          "shadcn/require-static-classes": "error",
          "shadcn/no-restyle": ["error", { allow: ["layout"] }],
        },
      },
      {
        files: ["src/**/*.{ts,tsx}"],
        ignores: ["src/components/thread-ui/**"],
        plugins: {
          "client-ui": { rules: { "card-structure": cardStructure } },
        },
        rules: {
          "client-ui/card-structure": "error",
          "no-restricted-syntax": [
            "error",
            {
              selector:
                "JSXOpeningElement[name.type='JSXIdentifier'][name.name=/^(input|button|select|textarea|label|fieldset|table)$/]",
              message:
                "Use the existing Thread UI/shadcn control, Field, or DataTable instead of a native UI control. Use FormLayout for custom form layout.",
            },
          ],
          "no-restricted-imports": [
            "error",
            {
              paths: [
                "button",
                "input",
                "textarea",
                "select",
                "radio-group",
              ].map((component) => ({
                name: `@/components/ui/${component}`,
                message: `Use @/components/thread-ui/${component} in application code.`,
              })),
            },
          ],
        },
      },
      {
        files: ["src/components/thread-ui/**"],
        rules: {
          // Component implementations define their own appearance and variants.
          "shadcn/no-restyle": "off",
          "shadcn/no-arbitrary-values": "off",
          "shadcn/require-static-classes": "off",
        },
      },
      {
        files: ["src/components/thread-ui/badge/index.tsx"],
        rules: {
          // Badge's color variants intentionally use these light/dark palette shades.
          "shadcn/no-raw-colors": [
            "error",
            {
              allow: [
                "border-*-200",
                "border-*-800",
                "bg-*-100",
                "bg-*-950",
                "text-*-800",
                "text-*-200",
              ],
            },
          ],
        },
      },
    ],
  },
]);
