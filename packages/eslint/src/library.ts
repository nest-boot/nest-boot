import type { Linter } from "eslint";

import { createCommonConfig } from "./common.js";
import structure from "./library-structure-config.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot libraries.
 */
const library: Linter.Config[] = [
  ...createCommonConfig("library"),
  ...structure,
];

export default library;
