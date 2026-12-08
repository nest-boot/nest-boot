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
 * Collects local binding names exported via `export { name }` specifiers in `program`.
 * @param program - Root `Program` AST node.
 * @returns Set of locally declared identifier names re-exported from the file.
 */
export function collectLocalExports(program: TSESTree.Program): Set<string> {
  const localExports = new Set<string>();
  for (const statement of program.body) {
    if (
      statement.type === AST_NODE_TYPES.ExportNamedDeclaration &&
      !statement.source
    ) {
      for (const specifier of statement.specifiers) {
        if (specifier.local.type === AST_NODE_TYPES.Identifier) {
          localExports.add(specifier.local.name);
        }
      }
    }
  }
  return localExports;
}

/**
 * Finds the binding, top-level scope, and export visibility of a standalone declaration.
 * @param node - Class or function to inspect.
 * @param localExports - Optional local identifier names exported via `export { ... }`.
 * @returns Binding name, whether it is declared at top level, and whether it is exported.
 */
export function declarationBinding(
  node: ClassNode | FunctionNode,
  localExports?: ReadonlySet<string>,
): {
  name: string;
  topLevel: boolean;
  exported: boolean;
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
  let directExport = false;
  if (
    declaration.parent?.type === AST_NODE_TYPES.ExportNamedDeclaration ||
    declaration.parent?.type === AST_NODE_TYPES.ExportDefaultDeclaration
  ) {
    directExport = true;
    declaration = declaration.parent;
  }
  const name = id?.type === AST_NODE_TYPES.Identifier ? id.name : "";
  const topLevel = declaration.parent?.type === AST_NODE_TYPES.Program;
  const exported =
    topLevel &&
    (directExport || (name !== "" && localExports?.has(name) === true));
  return {
    name,
    topLevel,
    exported,
  };
}
