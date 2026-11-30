import type { Linter } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import structure from "./library-structure-config.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot libraries.
 */
const library: Linter.Config[] = [
  ...base,
  ...nestBoot.configs.recommended,
  ...structure,
];

export default library;
