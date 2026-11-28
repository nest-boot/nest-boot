import type { Linter } from "eslint";

import structure from "./app-structure-config.js";
import base from "./base.js";
import nestBoot from "./index.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot applications.
 */
const app: Linter.Config[] = [
  { ignores: ["src/database/migrations/**"] },
  ...base,
  ...nestBoot.configs.recommended,
  ...structure,
];

export default app;
