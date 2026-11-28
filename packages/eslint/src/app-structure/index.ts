import type { ESLint } from "eslint";

import { classDefinition } from "./class-definition.js";
import { dependencies } from "./dependencies.js";
import { moduleDefinition } from "./module-definition.js";
import { noRuntimeCycle } from "./no-runtime-cycle.js";
import { reexportedDependencies } from "./reexported-dependencies.js";
import { toOneRelationReference } from "./to-one-relation-reference.js";

export const appStructure: ESLint.Plugin = {
  rules: {
    "class-definition": classDefinition,
    dependencies,
    "module-definition": moduleDefinition,
    "no-runtime-cycle": noRuntimeCycle,
    "reexported-dependencies": reexportedDependencies,
    "to-one-relation-reference": toOneRelationReference,
  } as unknown as NonNullable<ESLint.Plugin["rules"]>,
};
