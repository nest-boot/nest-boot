import type { Linter } from "eslint";

import structure from "./app-structure-config.js";
import recommended from "./recommended.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot applications.
 */
const app: Linter.Config[] = [
  { ignores: ["src/database/migrations/**"] },
  ...recommended,
  ...structure,
];

export default app;
