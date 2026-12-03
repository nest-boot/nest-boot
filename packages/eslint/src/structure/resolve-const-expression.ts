import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";

/**
 * Follows local const identifiers to the expression used in module metadata.
 * @param expression - Expression in the metadata.
 * @param source - Source used to resolve lexical bindings.
 * @returns The initializer, or the original reference for imports and other bindings.
 */
export function resolveConstExpression(
  expression: TSESTree.Expression,
  source: Readonly<TSESLint.SourceCode>,
): TSESTree.Expression {
  const seen = new Set<TSESTree.Expression>();
  while (
    expression.type === AST_NODE_TYPES.Identifier &&
    !seen.has(expression)
  ) {
    seen.add(expression);
    const binding = ASTUtils.findVariable(
      source.getScope(expression),
      expression,
    );
    const def = binding?.defs[0];
    if (
      def?.type !== Scope.DefinitionType.Variable ||
      def.parent.kind !== "const" ||
      def.node.id.type !== AST_NODE_TYPES.Identifier ||
      !def.node.init
    ) {
      break;
    }
    expression = def.node.init;
  }
  return expression;
}
