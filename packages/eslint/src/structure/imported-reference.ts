import {
  AST_NODE_TYPES,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";

type DecoratedNode =
  | TSESTree.ClassDeclaration
  | TSESTree.ClassExpression
  | TSESTree.MethodDefinition;

/**
 * Resolves a named or namespace member import without matching local lookalikes.
 * @param reference - Expression referencing the imported value.
 * @param sourceCode - Source used to look up lexical bindings.
 * @param source - Module specifier or predicate matching the exporting module.
 * @returns The imported name, when the reference is bound to that module.
 */
export function importedReferenceName(
  reference: TSESTree.Expression,
  sourceCode: Readonly<TSESLint.SourceCode>,
  source: string | ((moduleSpecifier: string) => boolean),
): string | undefined {
  const property =
    reference.type === AST_NODE_TYPES.MemberExpression &&
    !reference.computed &&
    reference.property.type === AST_NODE_TYPES.Identifier
      ? reference.property.name
      : undefined;
  const identifier =
    reference.type === AST_NODE_TYPES.MemberExpression && property
      ? reference.object
      : reference;
  if (identifier.type !== AST_NODE_TYPES.Identifier) {
    return;
  }

  const matchesSource =
    typeof source === "function"
      ? source
      : (moduleSpecifier: string) => moduleSpecifier === source;

  for (
    let scope: ReturnType<TSESLint.SourceCode["getScope"]> | null =
      sourceCode.getScope(identifier);
    scope;
    scope = scope.upper
  ) {
    const binding = scope.set.get(identifier.name);
    if (!binding) {
      continue;
    }

    for (const definition of binding.defs) {
      if (
        definition.type !== Scope.DefinitionType.ImportBinding ||
        definition.parent.type !== AST_NODE_TYPES.ImportDeclaration ||
        !matchesSource(definition.parent.source.value)
      ) {
        continue;
      }
      const { node } = definition;
      if (property && node.type === AST_NODE_TYPES.ImportNamespaceSpecifier) {
        return property;
      }
      if (!property && node.type === AST_NODE_TYPES.ImportSpecifier) {
        return node.imported.type === AST_NODE_TYPES.Identifier
          ? node.imported.name
          : node.imported.value;
      }
    }
    return;
  }
}

/**
 * Resolves decorator bindings, including aliases and namespace imports.
 * @param node - Class or method whose decorators are inspected.
 * @param sourceCode - Source used to look up lexical bindings.
 * @param source - Module that exports the decorator.
 * @param name - Exported name of the decorator.
 * @returns Whether the node uses the imported decorator.
 */
export function hasImportedDecorator(
  node: DecoratedNode,
  sourceCode: Readonly<TSESLint.SourceCode>,
  source: string,
  name: string,
): boolean {
  return node.decorators.some(
    ({ expression }) =>
      expression.type === AST_NODE_TYPES.CallExpression &&
      importedReferenceName(expression.callee, sourceCode, source) === name,
  );
}
