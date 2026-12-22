import { createRule } from "../utils/createRule.js";
import { restrictDatabaseMethods } from "../utils/database-method.js";

const methods = new Set(["execute"]);

export default createRule<[], "restricted">({
  name: "database-no-raw-sql",
  meta: {
    type: "problem",
    docs: {
      description:
        "disallow raw SQL execution on MikroORM entity managers, connections and drivers",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      restricted:
        "{{owner}}.execute() runs SQL directly. Prefer repository methods or a read QueryBuilder. Use managed entities and flush() for writes.",
    },
  },
  create(context) {
    return restrictDatabaseMethods(
      context,
      methods,
      (owner) =>
        owner.endsWith("EntityManager") ||
        owner.endsWith("Connection") ||
        owner.endsWith("Driver"),
    );
  },
});
