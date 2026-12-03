import type { Linter } from "eslint";

import structure from "./app-structure-config.js";
import recommended from "./recommended.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot applications.
 */
const app: Linter.Config[] = [
  {
    ignores: [
      "src/database/migrations/**",
      "!src/database/migrations/**/",
      "!src/database/migrations/**/*.{spec,spec-d,test,e2e-spec,test-d,type-test}.*",
    ],
  },
  ...recommended,
  ...structure,
];

export default app;
