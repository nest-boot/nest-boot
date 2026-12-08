import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";

import {
  findEnclosingPackage,
  getSymbolOriginName,
  matchesDirectModule,
  type ModuleMatcher,
  resolveSymbolOriginName,
} from "./package-origin.js";

export {
  findEnclosingPackage,
  getSymbolOriginName,
  matchesDirectModule,
  type ModuleMatcher,
};

const getSpecifierImportedName = (
  specifier: TSESTree.ImportSpecifier,
): string =>
  ASTUtils.isIdentifier(specifier.imported)
    ? specifier.imported.name
    : specifier.imported.value;

/**
 * Extracts the root identifier and optional member property name from a reference node.
 * @param node - The identifier, member expression, or qualified type name node.
 * @param source - The ESLint source code for scope-aware property name evaluation.
 * @returns The root identifier and static member name, or null when unsupported.
 */
function extractReferenceParts(
  node: TSESTree.Node,
  source: Readonly<SourceCode>,
): {
  identifier: TSESTree.Identifier;
  member: string | null;
} | null {
  if (ASTUtils.isIdentifier(node)) {
    return { identifier: node, member: null };
  }
  if (
    node.type === AST_NODE_TYPES.MemberExpression &&
    ASTUtils.isIdentifier(node.object)
  ) {
    const member = ASTUtils.getPropertyName(node, source.getScope(node));
    return member ? { identifier: node.object, member } : null;
  }
  if (
    node.type === AST_NODE_TYPES.TSQualifiedName &&
    ASTUtils.isIdentifier(node.left)
  ) {
    return { identifier: node.left, member: node.right.name };
  }
  return null;
}

/**
 * Resolves the `Scope.Variable` bound to `identifier`, preferring `@typescript-eslint/scope-manager`'s
 * resolved reference (which separates type vs value namespaces) before falling back to lexical lookup.
 * @param source - The ESLint source code for the current file.
 * @param identifier - Identifier AST node to resolve.
 * @returns Resolved `Scope.Variable`, or null when unbound.
 */
function resolveIdentifierVariable(
  source: Readonly<SourceCode>,
  identifier: TSESTree.Identifier,
): Scope.Variable | null {
  for (
    let scope: Scope.Scope | null = source.getScope(identifier);
    scope;
    scope = scope.upper
  ) {
    const ref = scope.references.find(
      (candidate) => candidate.identifier === identifier,
    );
    if (ref) {
      return ref.resolved;
    }
  }
  return ASTUtils.findVariable(source.getScope(identifier), identifier);
}

/**
 * Resolves `node` to its underlying root variable and optional namespace member,
 * unwrapping `const { Exported: Local } = ns` destructuring bindings.
 * @param source - The ESLint source code for the current file.
 * @param node - Reference AST node.
 * @returns Resolved identifier, member name, and `Scope.Variable`, or null when unsupported.
 */
export function resolveEffectiveReference(
  source: Readonly<SourceCode>,
  node: TSESTree.Node,
): {
  identifier: TSESTree.Identifier;
  member: string | null;
  variable: Scope.Variable | null;
} | null {
  const parts = extractReferenceParts(node, source);
  if (!parts) {
    return null;
  }
  let { identifier, member } = parts;
  let variable = resolveIdentifierVariable(source, identifier);
  if (member === null && variable?.defs.length === 1) {
    const def = variable.defs[0];
    if (
      def.type === Scope.DefinitionType.Variable &&
      def.parent?.type === AST_NODE_TYPES.VariableDeclaration &&
      def.parent.kind === "const" &&
      def.node.id.type === AST_NODE_TYPES.ObjectPattern &&
      def.node.init !== null &&
      ASTUtils.isIdentifier(def.node.init)
    ) {
      let destructuredMember: string | null = null;
      for (const candidate of def.node.id.properties) {
        if (
          candidate.type === AST_NODE_TYPES.Property &&
          candidate.value === def.name
        ) {
          destructuredMember = ASTUtils.getPropertyName(
            candidate,
            source.getScope(candidate),
          );
          break;
        }
      }
      if (destructuredMember) {
        identifier = def.node.init;
        member = destructuredMember;
        variable = resolveIdentifierVariable(source, identifier);
      }
    }
  }
  return { identifier, member, variable };
}

/**
 * Resolves the lexical scope to start variable lookups from for `location`.
 * @param source - The ESLint source code for the current file.
 * @param location - The AST node whose visible scope should be inspected.
 * @returns Starting `Scope` (module scope when `location` is `Program`).
 */
function getLookupScope(
  source: Readonly<SourceCode>,
  location: TSESTree.Node,
): Scope.Scope {
  if (location === source.ast) {
    return (
      source.scopeManager?.scopes.find(
        (candidate) => candidate.type === Scope.ScopeType.module,
      ) ?? source.getScope(location)
    );
  }
  return source.getScope(location);
}

/**
 * Finds the nearest visible `Scope.Variable` for `name` starting at `lookupScope`.
 * @param lookupScope - Starting lexical scope.
 * @param name - Variable name to resolve.
 * @param ignorePureTypeDefs - When true, skips inner variables that only declare types.
 * @returns Matching `Scope.Variable`, or null when unbound.
 */
function findVisibleBindingVariable(
  lookupScope: Scope.Scope,
  name: string,
  ignorePureTypeDefs: boolean,
): Scope.Variable | null {
  for (
    let scope: Scope.Scope | null = lookupScope;
    scope;
    scope = scope.upper
  ) {
    const variable = scope.set.get(name);
    if (!variable) {
      continue;
    }
    if (
      ignorePureTypeDefs &&
      variable.defs.length > 0 &&
      variable.defs.every((def) => def.type === Scope.DefinitionType.Type)
    ) {
      continue;
    }
    return variable;
  }
  return null;
}

/**
 * Finds an in-scope named import specifier from `modules` matching `exportedName`.
 * @param source - The ESLint source code for the current file.
 * @param modules - Target module specifier(s).
 * @param exportedName - Exported symbol name to match.
 * @param location - AST node where the binding must be visible.
 * @param ignorePureTypeShadowing - Whether inner `type` declarations should not shadow outer imports.
 * @returns Matching import declaration and specifier, if present.
 */
export function findVisibleImport(
  source: Readonly<SourceCode>,
  modules: ModuleMatcher,
  exportedName: string,
  location: TSESTree.Node,
  ignorePureTypeShadowing = true,
):
  | {
      declaration: TSESTree.ImportDeclaration;
      specifier: TSESTree.ImportSpecifier;
    }
  | undefined {
  const lookupScope = getLookupScope(source, location);
  const candidates = source.ast.body.flatMap((statement) => {
    if (statement.type !== AST_NODE_TYPES.ImportDeclaration) {
      return [];
    }
    const isDirect = matchesDirectModule(modules, statement.source.value);
    return statement.specifiers.flatMap((specifier) => {
      if (specifier.type !== AST_NODE_TYPES.ImportSpecifier) {
        return [];
      }
      const matchesSymbol = isDirect
        ? getSpecifierImportedName(specifier) === exportedName
        : resolveSymbolOriginName(source, modules, specifier, null) ===
          exportedName;
      if (!matchesSymbol) {
        return [];
      }
      const visibleVar = findVisibleBindingVariable(
        lookupScope,
        specifier.local.name,
        ignorePureTypeShadowing,
      );
      const resolvesToSpecifier = visibleVar?.defs.some(
        (def) =>
          def.type === Scope.DefinitionType.ImportBinding &&
          def.node === specifier,
      );
      return resolvesToSpecifier
        ? [{ declaration: statement, specifier, isDirect }]
        : [];
    });
  });

  const valueCandidates = candidates.filter(
    ({ declaration, specifier }) =>
      declaration.importKind !== "type" && specifier.importKind !== "type",
  );
  const preferred = valueCandidates.length > 0 ? valueCandidates : candidates;
  const directPreferred = preferred.filter((item) => item.isDirect);
  const pool = directPreferred.length > 0 ? directPreferred : preferred;
  return (
    pool.find(({ specifier }) => specifier.local.name === exportedName) ??
    pool[0]
  );
}

/**
 * Resolves the canonical exported name referenced by `node` when imported from `modules`
 * (or referenced as an unshadowed ambient identifier in standalone rule snippets).
 * @param source - The ESLint source code for the current file.
 * @param modules - Candidate module specifier(s).
 * @param node - Reference AST node (identifier, member expression, or qualified name).
 * @param _filename - Optional file path (retained for call-site compatibility).
 * @returns Canonical exported symbol name, or null when bound elsewhere.
 */
export function getImportedName(
  source: Readonly<SourceCode>,
  modules: ModuleMatcher,
  node: TSESTree.Node,
  _filename?: string,
): string | null {
  const resolved = resolveEffectiveReference(source, node);
  if (!resolved) {
    return null;
  }
  const { identifier, member, variable } = resolved;
  if (!variable || variable.defs.length === 0) {
    return member === null ? identifier.name : null;
  }
  for (const def of variable.defs) {
    if (
      def.type !== Scope.DefinitionType.ImportBinding ||
      def.parent.type !== AST_NODE_TYPES.ImportDeclaration
    ) {
      continue;
    }
    const isDirect = matchesDirectModule(modules, def.parent.source.value);
    if (member === null && def.node.type === AST_NODE_TYPES.ImportSpecifier) {
      if (isDirect) {
        return getSpecifierImportedName(def.node);
      }
      const origin = resolveSymbolOriginName(source, modules, def.node, null);
      if (origin) {
        return origin;
      }
    }
    if (
      member !== null &&
      def.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier
    ) {
      if (isDirect) {
        return member;
      }
      const origin = resolveSymbolOriginName(source, modules, def.node, member);
      if (origin) {
        return origin;
      }
    }
  }
  return null;
}

/**
 * Checks whether `node` resolves to a type-only import that is erased at runtime.
 * @param source - The ESLint source code for the current file.
 * @param node - Reference AST node to check.
 * @returns True when backed by a `type` import declaration or specifier.
 */
export function isTypeOnlyImportReference(
  source: Readonly<SourceCode>,
  node: TSESTree.Node,
): boolean {
  const resolved = resolveEffectiveReference(source, node);
  if (!resolved?.variable) {
    return false;
  }
  return resolved.variable.defs.some(
    (def) =>
      def.type === Scope.DefinitionType.ImportBinding &&
      def.parent.type === AST_NODE_TYPES.ImportDeclaration &&
      (def.parent.importKind === "type" ||
        (def.node.type === AST_NODE_TYPES.ImportSpecifier &&
          def.node.importKind === "type")),
  );
}

/**
 * Checks whether a matching named import is visible at `location`.
 * @param source - The ESLint source code for the current file.
 * @param modules - Candidate module specifier(s).
 * @param name - Exported symbol name to look up.
 * @param valueOnly - Whether to require a non-type value import.
 * @param location - AST node where the import must be visible.
 * @param _filename - Optional file path (retained for call-site compatibility).
 * @returns True when a matching import binding exists.
 */
export function hasNamedImport(
  source: Readonly<SourceCode>,
  modules: ModuleMatcher,
  name: string,
  valueOnly = true,
  location: TSESTree.Node = source.ast,
  _filename?: string,
): boolean {
  const existing = findVisibleImport(
    source,
    modules,
    name,
    location,
    valueOnly,
  );
  return (
    existing !== undefined &&
    (!valueOnly ||
      (existing.declaration.importKind !== "type" &&
        existing.specifier.importKind !== "type"))
  );
}

/**
 * Resolves the local identifier to reference for `name` imported from `modules`,
 * reusing an existing alias or avoiding shadowed local bindings.
 * @param source - The ESLint source code for the current file.
 * @param modules - Candidate module specifier(s).
 * @param name - Exported symbol name to bind.
 * @param location - AST node where the identifier will be referenced.
 * @param _filename - Optional file path (retained for call-site compatibility).
 * @returns Safe local identifier name.
 */
export function getLocalImportBinding(
  source: Readonly<SourceCode>,
  modules: ModuleMatcher,
  name: string,
  location: TSESTree.Node = source.ast,
  _filename?: string,
): string {
  const existing = findVisibleImport(source, modules, name, location);
  if (existing) {
    return existing.specifier.local.name;
  }
  const lookupScope = getLookupScope(source, location);
  const moduleScope = getLookupScope(source, source.ast);
  const isOccupied = (candidate: string): boolean =>
    (ASTUtils.findVariable(lookupScope, candidate)?.defs.length ?? 0) > 0 ||
    (ASTUtils.findVariable(moduleScope, candidate)?.defs.length ?? 0) > 0;
  let local = name;
  for (let suffix = 2; isOccupied(local); suffix++) {
    local = `${name}${String(suffix)}`;
  }
  return local;
}
