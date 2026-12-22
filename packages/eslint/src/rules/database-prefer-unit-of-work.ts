import { createRule } from "../utils/createRule.js";
import { restrictDatabaseMethods } from "../utils/database-method.js";

const directWrites = new Set([
  "insert",
  "insertMany",
  "upsert",
  "upsertMany",
  "nativeUpdate",
  "nativeDelete",
]);
const builderWrites = new Set([
  "insert",
  "insertFrom",
  "update",
  "delete",
  "truncate",
]);
const driverWrites = new Set([
  "nativeInsert",
  "nativeInsertMany",
  "nativeUpdate",
  "nativeUpdateMany",
  "nativeDelete",
  "nativeClone",
]);
const methods = new Set([
  ...directWrites,
  ...builderWrites,
  ...driverWrites,
  "clone",
]);

export default createRule<[], "restricted">({
  name: "database-prefer-unit-of-work",
  meta: {
    type: "problem",
    docs: {
      description:
        "require Unit of Work writes for MikroORM entity lifecycle events",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      restricted:
        "{{owner}}.{{method}}() can bypass entity lifecycle subscribers. Persist, modify or remove managed entities and call flush() in the owning service.",
    },
  },
  create(context) {
    return restrictDatabaseMethods(context, methods, (owner, method) => {
      if (owner.endsWith("Driver")) {
        return driverWrites.has(method);
      }
      if (owner.endsWith("QueryBuilder")) {
        return builderWrites.has(method);
      }
      if (owner.endsWith("EntityManager")) {
        return method === "clone" || directWrites.has(method);
      }
      return owner.endsWith("EntityRepository") && directWrites.has(method);
    });
  },
});
