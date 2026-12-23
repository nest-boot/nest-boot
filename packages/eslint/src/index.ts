import { createRequire } from "node:module";

import type { ESLint, Linter } from "eslint";

import { rules } from "./rules/index.js";

const require = createRequire(import.meta.url);
const { version } = require("../package.json") as { version: string };

/** Flat configuration presets exported by the `@nest-boot/eslint` plugin. */
export type NestBootConfigs = Readonly<Record<"recommended", Linter.Config[]>>;

/** Standard ESLint v10 plugin exported by `@nest-boot/eslint`. */
export interface NestBootPlugin extends Omit<
  ESLint.Plugin,
  "configs" | "meta" | "rules"
> {
  readonly meta: NonNullable<ESLint.Plugin["meta"]>;
  readonly rules: NonNullable<ESLint.Plugin["rules"]>;
  readonly configs: NestBootConfigs;
}

const configs = {} as NestBootConfigs;

const plugin: NestBootPlugin = {
  meta: {
    name: "eslint-plugin-nest-boot",
    namespace: "nest-boot",
    version,
  },
  rules: rules as unknown as NonNullable<ESLint.Plugin["rules"]>,
  configs,
} satisfies ESLint.Plugin;

const recommendedRules: Linter.RulesRecord = Object.fromEntries(
  Object.entries(rules)
    .filter(([, rule]) => rule.meta.docs?.recommended)
    .map(([name]) => [`nest-boot/${name}`, "error"]),
);

const typescriptTestFiles = [
  "**/test/**/*.{ts,tsx,mts,cts}",
  "**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts}",
];

Object.assign(configs, {
  recommended: [
    {
      name: "@nest-boot/eslint/recommended",
      files: ["**/*.{ts,mts,cts,tsx}"],
      plugins: {
        "nest-boot": plugin,
      },
      rules: {
        ...recommendedRules,
        "nest-boot/dependency-injection-parameter-name": [
          "error",
          {
            aliases: {
              EntityManager: "em",
              MikroORM: "orm",
            },
          },
        ],
      },
    },
    {
      name: "@nest-boot/eslint/recommended/typescript-tests",
      files: typescriptTestFiles,
      plugins: {
        "nest-boot": plugin,
      },
      rules: {
        "nest-boot/database-no-entity-construction": "off",
        "nest-boot/database-no-filters": "off",
        "nest-boot/database-no-raw-sql": "off",
        "nest-boot/database-prefer-unit-of-work": "off",
        "nest-boot/graphql-require-describe-enum-type": "off",
        "nest-boot/graphql-require-description": "off",
      },
    },
    {
      name: "@nest-boot/eslint/recommended/javascript-test-layout",
      files: ["**/*.{js,jsx,mjs,cjs}"],
      plugins: {
        "nest-boot": plugin,
      },
      rules: {
        "nest-boot/test-layout": "error",
      },
    },
  ],
} satisfies NestBootConfigs);

export default plugin;
