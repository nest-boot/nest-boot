import { defineConfig } from "@eslint/config-helpers";
import type { Linter } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";

/**
 * Shared recommended ESLint flat configuration preset extending `@nest-boot/eslint/base`
 * with test-layout conventions and Nest Boot domain rules.
 */
const recommended: Linter.Config[] = defineConfig([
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

export default recommended;
