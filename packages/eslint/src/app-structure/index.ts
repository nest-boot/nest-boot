import type { ESLint } from "eslint";

import { createLayerDependencyRule } from "../structure/layer-dependencies.js";
import { sharedStructureRules } from "../structure/shared-rules.js";
import { classDefinition } from "./class-definition.js";
import { dependencies } from "./dependencies.js";
import { moduleDefinition } from "./module-definition.js";
import { moduleRegistration } from "./module-registration.js";
import { noDatabaseModuleReexport } from "./no-database-module-reexport.js";

export const appStructure: ESLint.Plugin = {
  rules: {
    ...sharedStructureRules,
    "class-definition": classDefinition,
    dependencies,
    "module-definition": moduleDefinition,
    "module-registration": moduleRegistration,
    "no-database-module-reexport": noDatabaseModuleReexport,
    "reexported-dependencies": createLayerDependencyRule("app"),
  } as unknown as NonNullable<ESLint.Plugin["rules"]>,
};
