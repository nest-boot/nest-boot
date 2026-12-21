import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";

import { getImportedName } from "../../utils/imports.js";

/**
 * Unwraps TypeScript type assertions, `satisfies`, and non-null expressions.
 * @param node - Expression AST node to unwrap.
 * @returns Innermost runtime expression AST node.
 */
export function unwrapExpression(node: TSESTree.Node): TSESTree.Node {
  let current = node;
  while (
    current.type === AST_NODE_TYPES.TSAsExpression ||
    current.type === AST_NODE_TYPES.TSSatisfiesExpression ||
    current.type === AST_NODE_TYPES.TSTypeAssertion ||
    current.type === AST_NODE_TYPES.TSNonNullExpression
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * Checks whether an AST node is a string literal or template literal.
 * @param node - AST node to inspect.
 * @returns True when `node` evaluates syntactically to a string or template literal.
 */
export function isStringLikeLiteral(node: TSESTree.Node): boolean {
  const unwrapped = unwrapExpression(node);
  return (
    (unwrapped.type === AST_NODE_TYPES.Literal &&
      typeof unwrapped.value === "string") ||
    unwrapped.type === AST_NODE_TYPES.TemplateLiteral
  );
}

/**
 * Checks whether an AST node is a function expression or arrow function.
 * @param node - AST node to inspect.
 * @returns True when `node` is a function expression.
 */
export function isFunctionLike(node: TSESTree.Node): boolean {
  const unwrapped = unwrapExpression(node);
  return (
    unwrapped.type === AST_NODE_TYPES.ArrowFunctionExpression ||
    unwrapped.type === AST_NODE_TYPES.FunctionExpression
  );
}

/**
 * Checks whether a `Scope.Variable` is mutated after initialization via member writes or mutating helpers.
 * @param variable - Scope variable to inspect.
 * @returns True when a reference mutates the bound object.
 */
function isMutatedObjectVariable(variable: Scope.Variable): boolean {
  return variable.references.some((ref) => {
    if (ref.init) {
      return false;
    }
    const parent = ref.identifier.parent;
    if (
      parent.type === AST_NODE_TYPES.MemberExpression &&
      parent.object === ref.identifier
    ) {
      const outer = parent.parent;
      if (
        (outer.type === AST_NODE_TYPES.AssignmentExpression &&
          outer.left === parent) ||
        (outer.type === AST_NODE_TYPES.UnaryExpression &&
          outer.operator === "delete")
      ) {
        return true;
      }
    }
    return (
      parent.type === AST_NODE_TYPES.CallExpression &&
      parent.arguments[0] === ref.identifier
    );
  });
}

/**
 * Resolves a static `const` binding initializer when it is unmutated.
 * @param source - ESLint source code.
 * @param node - Expression node (potentially an `Identifier`).
 * @returns Unwrapped `const` initializer node, or the unwrapped node itself.
 */
export function resolveConstExpression(
  source: Readonly<SourceCode>,
  node: TSESTree.Node,
): TSESTree.Node {
  const unwrapped = unwrapExpression(node);
  if (!ASTUtils.isIdentifier(unwrapped)) {
    return unwrapped;
  }
  const variable = ASTUtils.findVariable(source.getScope(unwrapped), unwrapped);
  if (variable?.defs.length !== 1) {
    return unwrapped;
  }
  const def = variable.defs[0];
  if (
    def.type !== Scope.DefinitionType.Variable ||
    def.parent.type !== AST_NODE_TYPES.VariableDeclaration ||
    def.parent.kind !== "const" ||
    !def.node.init ||
    isMutatedObjectVariable(variable)
  ) {
    return unwrapped;
  }
  return unwrapInitializer(source, def.node.init);
}

/**
 * Unwraps type annotations and Object.freeze without following another binding.
 * @param source - ESLint source code.
 * @param node - Initializer of a const declaration.
 * @returns The expression that provides the runtime value.
 */
function unwrapInitializer(source: Readonly<SourceCode>, node: TSESTree.Node) {
  const init = unwrapExpression(node);
  if (
    init.type === AST_NODE_TYPES.CallExpression &&
    init.callee.type === AST_NODE_TYPES.MemberExpression &&
    ASTUtils.isIdentifier(init.callee.object) &&
    init.callee.object.name === "Object" &&
    ASTUtils.getPropertyName(init.callee, source.getScope(init.callee)) ===
      "freeze"
  ) {
    const firstArg = init.arguments[0];
    if (firstArg && firstArg.type !== AST_NODE_TYPES.SpreadElement) {
      return unwrapExpression(firstArg);
    }
  }
  return init;
}

/**
 * Finds a non-method `Property` with a static key name inside an `ObjectExpression`.
 * @param source - ESLint source code.
 * @param obj - Object expression to search.
 * @param name - Property key name to match.
 * @returns Matching `TSESTree.Property`, or null.
 */
export function findStaticProperty(
  source: Readonly<SourceCode>,
  obj: TSESTree.ObjectExpression,
  name: string,
): TSESTree.Property | null {
  for (const prop of obj.properties) {
    if (
      prop.type === AST_NODE_TYPES.Property &&
      prop.kind === "init" &&
      ASTUtils.getPropertyName(prop, source.getScope(prop)) === name
    ) {
      return prop;
    }
  }
  return null;
}

/**
 * Checks whether an `ObjectExpression` contains an opaque spread that cannot be statically resolved.
 * @param source - ESLint source code.
 * @param obj - Object expression to inspect.
 * @returns True when at least one `SpreadElement` does not resolve to a static `ObjectExpression`.
 */
export function hasOpaqueSpread(
  source: Readonly<SourceCode>,
  obj: TSESTree.ObjectExpression,
): boolean {
  return obj.properties.some(
    (prop) =>
      prop.type === AST_NODE_TYPES.SpreadElement &&
      resolveConstExpression(source, prop.argument).type !==
        AST_NODE_TYPES.ObjectExpression,
  );
}

/**
 * Finds a static property in `obj` or in any statically resolved spread `ObjectExpression`.
 * @param source - ESLint source code.
 * @param obj - Object expression to search.
 * @param name - Property key name to match.
 * @returns Matching `TSESTree.Property`, or null.
 */
export function findPropertyWithSpreads(
  source: Readonly<SourceCode>,
  obj: TSESTree.ObjectExpression,
  name: string,
): TSESTree.Property | null {
  let matched: TSESTree.Property | null = null;
  for (const prop of obj.properties) {
    if (
      prop.type === AST_NODE_TYPES.Property &&
      prop.kind === "init" &&
      ASTUtils.getPropertyName(prop, source.getScope(prop)) === name
    ) {
      matched = prop;
    } else if (prop.type === AST_NODE_TYPES.SpreadElement) {
      const spreadTarget = resolveConstExpression(source, prop.argument);
      if (spreadTarget.type === AST_NODE_TYPES.ObjectExpression) {
        matched =
          findPropertyWithSpreads(source, spreadTarget, name) ?? matched;
      }
    }
  }
  return matched;
}

/**
 * Evaluates the status of a `description` value expression.
 * @param source - ESLint source code.
 * @param valueNode - Value AST node assigned to `description`.
 * @returns `"valid"`, `"missing"`, or `"empty"`.
 */
export function evaluateDescriptionValue(
  source: Readonly<SourceCode>,
  valueNode: TSESTree.Node,
): "valid" | "missing" | "empty" {
  const resolved = resolveConstExpression(source, valueNode);
  if (ASTUtils.isIdentifier(resolved) && resolved.name === "undefined") {
    return "missing";
  }
  if (resolved.type === AST_NODE_TYPES.Literal) {
    if (resolved.value === null) {
      return "empty";
    }
    if (typeof resolved.value === "string") {
      return resolved.value.trim().length > 0 ? "valid" : "empty";
    }
    return "valid";
  }
  if (resolved.type === AST_NODE_TYPES.TemplateLiteral) {
    if (resolved.expressions.length > 0) {
      return "valid";
    }
    const text =
      resolved.quasis[0]?.value.cooked ?? resolved.quasis[0]?.value.raw ?? "";
    return text.trim().length > 0 ? "valid" : "empty";
  }
  return "valid";
}

/**
 * Resolves only enum objects created in this file. Freezing an imported value
 * preserves its identity, so it cannot own a new declaration on hot reload.
 * @param source - ESLint source code.
 * @param node - Enum reference.
 * @returns The local declaration or literal, if known.
 */
export function localEnumDeclaration(
  source: Readonly<SourceCode>,
  node: TSESTree.Node,
) {
  const ref = unwrapExpression(node);
  if (!ASTUtils.isIdentifier(ref)) {
    return;
  }
  const variable = ASTUtils.findVariable(source.getScope(ref), ref);
  for (const def of variable?.defs ?? []) {
    if (def.node.type === AST_NODE_TYPES.TSEnumDeclaration) {
      return def.node;
    }
    if (
      def.type === Scope.DefinitionType.Variable &&
      def.parent.kind === "const" &&
      def.node.init
    ) {
      const init = unwrapInitializer(source, def.node.init);
      if (init.type === AST_NODE_TYPES.ObjectExpression) {
        return init;
      }
    }
  }
}

/**
 * Extracts the named members of a local TypeScript enum or literal.
 * @param source - ESLint source code.
 * @param enumRef - First argument of describeEnumType.
 * @returns Known member names, or null for an unresolved definition.
 */
export function resolveStaticEnumMembers(
  source: Readonly<SourceCode>,
  enumRef: TSESTree.Node,
): string[] | null {
  const declaration = localEnumDeclaration(source, enumRef);
  if (!declaration) {
    return null;
  }
  if (declaration.type === AST_NODE_TYPES.TSEnumDeclaration) {
    return declaration.body.members.map(({ id }) =>
      ASTUtils.isIdentifier(id) ? id.name : id.value,
    );
  }
  const keys: string[] = [];
  for (const prop of declaration.properties) {
    if (prop.type !== AST_NODE_TYPES.Property) {
      return null;
    }
    const key = ASTUtils.getPropertyName(prop, source.getScope(prop));
    if (!key) {
      return null;
    }
    keys.push(key);
  }
  return keys;
}

/**
 * Finds static enum declarations passed to GraphQLModule.forFeature.
 * @param source - ESLint source code.
 * @param node - Candidate registration.
 * @returns Elements of a statically known enums array.
 */
export function resolveFeatureEnums(
  source: Readonly<SourceCode>,
  node: TSESTree.CallExpression,
) {
  const {
    callee,
    arguments: [options],
  } = node;
  if (
    !options ||
    callee.type !== AST_NODE_TYPES.MemberExpression ||
    !ASTUtils.isIdentifier(callee.property) ||
    callee.property.name !== "forFeature" ||
    getImportedName(source, "@nest-boot/graphql", callee.object) !==
      "GraphQLModule"
  ) {
    return [];
  }
  const feature = resolveConstExpression(source, options);
  if (feature.type !== AST_NODE_TYPES.ObjectExpression) {
    return [];
  }
  const enums = findPropertyWithSpreads(source, feature, "enums");
  if (!enums) {
    return [];
  }
  const entries = resolveConstExpression(source, enums.value);
  return entries.type === AST_NODE_TYPES.ArrayExpression
    ? entries.elements
    : [];
}

/**
 * Checks whether an AST expression resolves to `undefined` or `null`.
 * @param node - Resolved AST node.
 * @returns True when `node` represents `undefined` or `null`.
 */
export function isNullishNode(node: TSESTree.Node): boolean {
  return (
    (ASTUtils.isIdentifier(node) && node.name === "undefined") ||
    (node.type === AST_NODE_TYPES.Literal && node.value === null)
  );
}
