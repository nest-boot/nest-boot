import type { ESLint } from "eslint";

import { entityBaseClass } from "../structure/entity-base-class.js";
import { createLayerDependencyRule } from "../structure/layer-dependencies.js";
import { noRuntimeCycle } from "../structure/no-runtime-cycle.js";
import { toOneRelationReference } from "../structure/to-one-relation-reference.js";
import { classDefinition } from "./class-definition.js";
import { dependencies } from "./dependencies.js";
import { moduleDefinition } from "./module-definition.js";
import { moduleRegistration } from "./module-registration.js";
import { noDatabaseModuleReexport } from "./no-database-module-reexport.js";
import { noRepositoryExport } from "./no-repository-export.js";

export const appStructure: ESLint.Plugin = {
  rules: {
    "class-definition": classDefinition,
    dependencies,
    "entity-base-class": entityBaseClass,
    "module-definition": moduleDefinition,
    "module-registration": moduleRegistration,
    "no-database-module-reexport": noDatabaseModuleReexport,
    "no-repository-export": noRepositoryExport,
    "no-runtime-cycle": noRuntimeCycle,
    "reexported-dependencies": createLayerDependencyRule("app"),
    "to-one-relation-reference": toOneRelationReference,
  } as unknown as NonNullable<ESLint.Plugin["rules"]>,
};
