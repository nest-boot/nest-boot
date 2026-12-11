import type { Linter } from "eslint";

import structure from "./app-structure-config.js";
import { createCommonConfig } from "./common.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot applications.
 */
const app: Linter.Config[] = [
  { ignores: ["src/database/migrations/**"] },
  ...createCommonConfig("app"),
  ...structure,
];

export default app;
