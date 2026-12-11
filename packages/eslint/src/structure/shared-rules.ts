import { entityBaseClass } from "./entity-base-class.js";
import { noRuntimeCycle } from "./no-runtime-cycle.js";
import { toOneRelationReference } from "./to-one-relation-reference.js";

export const sharedStructureRules = {
  "entity-base-class": entityBaseClass,
  "no-runtime-cycle": noRuntimeCycle,
  "to-one-relation-reference": toOneRelationReference,
};
