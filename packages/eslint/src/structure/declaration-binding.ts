import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type FunctionNode =
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.ArrowFunctionExpression;

// Walk through declaration wrappers, but leave inline callbacks and methods alone.
const declarationWrappers = new Set<AST_NODE_TYPES>([
  AST_NODE_TYPES.TSAsExpression,
  AST_NODE_TYPES.TSSatisfiesExpression,
  AST_NODE_TYPES.TSTypeAssertion,
  AST_NODE_TYPES.TSNonNullExpression,
]);

/**
 * Finds the binding and scope of a standalone declaration.
 * @param node - Class or function to inspect.
 * @returns Its binding name and whether it is declared at the top level.
 */
export function declarationBinding(node: ClassNode | FunctionNode): {
  name: string;
  topLevel: boolean;
} {
  let declaration: TSESTree.Node = node;
  while (
    declaration.parent &&
    declarationWrappers.has(declaration.parent.type)
  ) {
    declaration = declaration.parent;
  }
  let id: TSESTree.Node | null = "id" in node ? node.id : null;
  if (declaration.parent?.type === AST_NODE_TYPES.VariableDeclarator) {
    id = declaration.parent.id;
    declaration = declaration.parent.parent;
  }
  if (
    declaration.parent?.type === AST_NODE_TYPES.ExportNamedDeclaration ||
    declaration.parent?.type === AST_NODE_TYPES.ExportDefaultDeclaration
  ) {
    declaration = declaration.parent;
  }
  return {
    name: id?.type === AST_NODE_TYPES.Identifier ? id.name : "",
    topLevel: declaration.parent?.type === AST_NODE_TYPES.Program,
  };
}
