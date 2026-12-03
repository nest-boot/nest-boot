import type { Linter } from "eslint";

import structure from "./library-structure-config.js";
import recommended from "./recommended.js";

/**
 * Shared ESLint flat configuration preset for Nest Boot libraries.
 */
const library: Linter.Config[] = [...recommended, ...structure];

export default library;
