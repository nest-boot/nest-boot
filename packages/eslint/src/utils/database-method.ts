import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
} from "@typescript-eslint/utils";

import { getOptionalParserServices } from "./database.js";
import { mikroOrmMethodOwner } from "./database-repository.js";

/**
 * Reports calls whose resolved signature belongs to a restricted MikroORM API.
 * @param context - ESLint rule context.
 * @param methods - Candidate method names to check before resolving types.
 * @param matches - Matches the declaring class or interface and method name.
 * @returns A typed call visitor, or no visitors without type information.
 */
export function restrictDatabaseMethods(
  context: Readonly<TSESLint.RuleContext<"restricted", []>>,
  methods: ReadonlySet<string>,
  matches: (owner: string, method: string) => boolean,
): TSESLint.RuleListener {
  const source = context.sourceCode;
  const services = getOptionalParserServices(source);
  if (!services) {
    return {};
  }
  return {
    CallExpression(node) {
      const { callee } = node;
      if (callee.type !== AST_NODE_TYPES.MemberExpression) {
        return;
      }
      const method = ASTUtils.getPropertyName(callee, source.getScope(callee));
      if (!method || !methods.has(method)) {
        return;
      }
      const call = services.esTreeNodeToTSNodeMap.get(node);
      const owner = mikroOrmMethodOwner(
        services.checker.getResolvedSignature(call)?.declaration,
      );
      if (!owner || !matches(owner, method)) {
        return;
      }
      context.report({
        node: callee.property,
        messageId: "restricted",
        data: { owner, method },
      });
    },
  };
}
