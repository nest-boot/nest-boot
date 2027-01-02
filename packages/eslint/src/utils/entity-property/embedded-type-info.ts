import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope } from "@typescript-eslint/utils/ts-eslint";
import {
  isSymbolFlagSet,
  isTypeFlagSet,
  isTypeReference,
  unionConstituents,
} from "ts-api-utils";
import * as ts from "typescript";

import { getSymbolOriginName } from "../imports.js";
import { hasResolvedNullishType } from "./json-and-ts-inference.js";
import {
  DECORATOR_MODULES,
  type EntityPropertyContext,
  isNullishTypeNode,
} from "./shared.js";

/** Single resolved target class for a MikroORM `@Embedded(...)` property. */
export interface EmbeddedTargetClass {
  text: string;
  symbol?: ts.Symbol;
  reference?: TSESTree.Node;
  isEmbeddableClass: boolean;
}

/** Normalized TypeScript type metadata for an `@Embedded(...)` property. */
export interface EmbeddedTypeInfo {
  isNullable: boolean;
  isArray: boolean;
  targets: EmbeddedTargetClass[];
  elementTsType?: ts.Type;
  allTargetsAreEmbeddable: boolean;
  canSynthesizeTargetThunk: boolean;
}

/**
 * Resolves and unaliases a TypeScript symbol at an ESTree AST node.
 * @param ctx - Entity property context.
 * @param node - ESTree AST node.
 * @returns Unaliased TypeScript symbol, or undefined.
 */
export function resolveTargetSymbol(
  ctx: EntityPropertyContext,
  node: TSESTree.Node,
): ts.Symbol | undefined {
  try {
    const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(node);
    const raw = ctx.checker.getSymbolAtLocation(tsNode);
    return raw && isSymbolFlagSet(raw, ts.SymbolFlags.Alias)
      ? ctx.checker.getAliasedSymbol(raw)
      : raw;
  } catch {
    return undefined;
  }
}

/**
 * Collects MikroORM `@Embeddable(...)` decorator call expressions on `symbol`'s class declarations.
 * @param ctx - Entity property context.
 * @param symbol - Unaliased TypeScript symbol.
 * @returns Matching `@Embeddable(...)` call expressions.
 */
function getEmbeddableDecoratorCalls(
  ctx: EntityPropertyContext,
  symbol: ts.Symbol | undefined,
): ts.CallExpression[] {
  if (!symbol || !isSymbolFlagSet(symbol, ts.SymbolFlags.Class)) {
    return [];
  }
  const calls: ts.CallExpression[] = [];
  for (const decl of symbol.declarations ?? []) {
    if (!ts.isClassLike(decl) || !ts.canHaveDecorators(decl)) {
      continue;
    }
    for (const { expression } of ts.getDecorators(decl) ?? []) {
      if (!ts.isCallExpression(expression)) {
        continue;
      }
      const rawSym = ctx.checker.getSymbolAtLocation(expression.expression);
      const target =
        rawSym && isSymbolFlagSet(rawSym, ts.SymbolFlags.Alias)
          ? ctx.checker.getAliasedSymbol(rawSym)
          : rawSym;
      if (
        target &&
        getSymbolOriginName(target, DECORATOR_MODULES) === "Embeddable"
      ) {
        calls.push(expression);
      }
    }
  }
  return calls;
}

/**
 * Checks whether a TypeScript class symbol carries MikroORM's `@Embeddable(...)` decorator.
 * @param ctx - Entity property context.
 * @param symbol - Unaliased TypeScript symbol.
 * @returns True when any class declaration of `symbol` is decorated with `@Embeddable(...)`.
 */
export function isEmbeddableDecoratedSymbol(
  ctx: EntityPropertyContext,
  symbol: ts.Symbol | undefined,
): boolean {
  return getEmbeddableDecoratorCalls(ctx, symbol).length > 0;
}

/**
 * Checks whether `symbol` or one of its base classes declares `discriminatorColumn` in `@Embeddable(...)`.
 * @param ctx - Entity property context.
 * @param symbol - Unaliased target class symbol.
 * @param visited - Visited class symbols preventing inheritance cycles.
 * @returns True when polymorphic discriminator metadata is present on the hierarchy.
 */
function hasEmbeddableDiscriminatorColumn(
  ctx: EntityPropertyContext,
  symbol: ts.Symbol | undefined,
  visited = new Set<ts.Symbol>(),
): boolean {
  if (
    !symbol ||
    visited.has(symbol) ||
    !isSymbolFlagSet(symbol, ts.SymbolFlags.Class)
  ) {
    return false;
  }
  visited.add(symbol);

  const hasOwnDiscriminator = getEmbeddableDecoratorCalls(ctx, symbol).some(
    (call) => {
      const arg = call.arguments[0];
      if (!arg) {
        return false;
      }
      if (!ts.isObjectLiteralExpression(arg)) {
        return true;
      }
      return arg.properties.some(
        (prop) =>
          ts.isSpreadAssignment(prop) ||
          prop.name?.getText() === "discriminatorColumn",
      );
    },
  );

  if (hasOwnDiscriminator) {
    return true;
  }

  const classType = ctx.checker.getDeclaredTypeOfSymbol(symbol);
  if (!classType.isClassOrInterface()) {
    return false;
  }
  return ctx.checker
    .getBaseTypes(classType)
    .some((base) =>
      hasEmbeddableDiscriminatorColumn(ctx, base.getSymbol(), visited),
    );
}

/**
 * Extracts element type nodes from array, `ReadonlyArray`, or tuple AST annotations.
 * @param node - Type AST node.
 * @returns Array of element type AST nodes, or null when not an array/tuple type.
 */
function extractArrayOrTupleElementsAst(
  node: TSESTree.TypeNode,
): TSESTree.TypeNode[] | null {
  if (node.type === AST_NODE_TYPES.TSArrayType) {
    return [node.elementType];
  }
  if (
    node.type === AST_NODE_TYPES.TSTypeOperator &&
    node.operator === "readonly" &&
    node.typeAnnotation
  ) {
    return extractArrayOrTupleElementsAst(node.typeAnnotation);
  }
  if (
    node.type === AST_NODE_TYPES.TSTypeReference &&
    node.typeName.type === AST_NODE_TYPES.Identifier &&
    (node.typeName.name === "Array" || node.typeName.name === "ReadonlyArray")
  ) {
    return node.typeArguments?.params[0] ? [node.typeArguments.params[0]] : [];
  }
  if (node.type === AST_NODE_TYPES.TSTupleType) {
    return node.elementTypes.map((elem) => {
      const inner =
        elem.type === AST_NODE_TYPES.TSNamedTupleMember
          ? elem.elementType
          : elem;
      if (inner.type === AST_NODE_TYPES.TSOptionalType) {
        return inner.typeAnnotation;
      }
      if (inner.type === AST_NODE_TYPES.TSRestType) {
        return (
          extractArrayOrTupleElementsAst(inner.typeAnnotation)?.[0] ??
          inner.typeAnnotation
        );
      }
      return inner;
    });
  }
  return null;
}

/**
 * Finds an in-scope runtime binding name and import reference for a resolved class symbol.
 * @param ctx - Entity property context.
 * @param property - Class property AST node providing lexical scope.
 * @param classSymbol - Unaliased target class symbol.
 * @returns Visible local binding text and optional import specifier reference, or null.
 */
function findVisibleClassBinding(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
  classSymbol: ts.Symbol,
): { text: string; reference?: TSESTree.Node } | null {
  for (
    let scope: Scope.Scope | null = ctx.source.getScope(property);
    scope;
    scope = scope.upper
  ) {
    for (const [localName, variable] of scope.set) {
      for (const def of variable.defs) {
        if (
          def.type !== Scope.DefinitionType.ClassName &&
          def.type !== Scope.DefinitionType.ImportBinding
        ) {
          continue;
        }
        if (resolveTargetSymbol(ctx, def.name) === classSymbol) {
          return {
            text: localName,
            reference:
              def.type === Scope.DefinitionType.ImportBinding
                ? def.name
                : undefined,
          };
        }
      }
    }
  }
  return null;
}

/**
 * Extracts normalized `@Embedded(...)` target, array, and nullability metadata from a property.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @returns Extracted embedded metadata, or null when unsupported/indeterminate.
 */
export function extractEmbeddedTypeInfo(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
): EmbeddedTypeInfo | null {
  let isNullable = property.optional;
  if (
    property.value?.type === AST_NODE_TYPES.Literal &&
    property.value.value === null
  ) {
    isNullable = true;
  }

  let baseTypeNode: TSESTree.TypeNode | null =
    property.typeAnnotation?.type === AST_NODE_TYPES.TSTypeAnnotation
      ? property.typeAnnotation.typeAnnotation
      : null;

  while (baseTypeNode) {
    if (baseTypeNode.type === AST_NODE_TYPES.TSUnionType) {
      if (baseTypeNode.types.some(isNullishTypeNode)) {
        isNullable = true;
      }
      const nonNullish: TSESTree.TypeNode[] = baseTypeNode.types.filter(
        (item) => !isNullishTypeNode(item),
      );
      if (nonNullish.length === 0) {
        baseTypeNode = null;
        break;
      }
      if (nonNullish.length === 1) {
        baseTypeNode = nonNullish[0];
        continue;
      }
      break;
    }
    if (
      baseTypeNode.type === AST_NODE_TYPES.TSTypeReference &&
      ctx.coreName(baseTypeNode.typeName) === "Opt"
    ) {
      const inner: TSESTree.TypeNode | null =
        baseTypeNode.typeArguments?.params[0] ?? null;
      if (!inner || inner === baseTypeNode) {
        break;
      }
      baseTypeNode = inner;
      continue;
    }
    break;
  }

  if (
    baseTypeNode?.type === AST_NODE_TYPES.TSTypeReference &&
    (ctx.coreName(baseTypeNode.typeName) === "Collection" ||
      ctx.coreName(baseTypeNode.typeName) === "Ref")
  ) {
    return null;
  }

  if (
    !isNullable &&
    baseTypeNode &&
    hasResolvedNullishType(ctx, baseTypeNode)
  ) {
    isNullable = true;
  }

  if (!baseTypeNode) {
    if (property.value?.type === AST_NODE_TYPES.NewExpression) {
      const callee = property.value.callee;
      if (
        ASTUtils.isIdentifier(callee) ||
        callee.type === AST_NODE_TYPES.MemberExpression
      ) {
        const sym = resolveTargetSymbol(ctx, callee);
        const isEmbeddableClass = isEmbeddableDecoratedSymbol(ctx, sym);
        return {
          isNullable,
          isArray: false,
          targets: [
            {
              text: ctx.source.getText(callee),
              symbol: sym,
              reference: callee,
              isEmbeddableClass,
            },
          ],
          allTargetsAreEmbeddable: isEmbeddableClass,
          canSynthesizeTargetThunk: isEmbeddableClass,
        };
      }
    }
    if (property.value?.type === AST_NODE_TYPES.ArrayExpression) {
      return {
        isNullable,
        isArray: true,
        targets: [],
        allTargetsAreEmbeddable: false,
        canSynthesizeTargetThunk: false,
      };
    }
    if (
      property.value?.type === AST_NODE_TYPES.Literal &&
      property.value.value === null
    ) {
      return {
        isNullable: true,
        isArray: false,
        targets: [],
        allTargetsAreEmbeddable: false,
        canSynthesizeTargetThunk: false,
      };
    }
    return null;
  }

  const tsBaseNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(baseTypeNode);
  const rawType = ts.isTypeNode(tsBaseNode)
    ? ctx.checker.getTypeFromTypeNode(tsBaseNode)
    : ctx.checker.getTypeAtLocation(tsBaseNode);
  const nonNullType = ctx.checker.getNonNullableType(rawType);
  if (
    isTypeFlagSet(
      nonNullType,
      ts.TypeFlags.Any |
        ts.TypeFlags.Unknown |
        ts.TypeFlags.Never |
        ts.TypeFlags.Void,
    )
  ) {
    return null;
  }

  let isArray = false;
  let targetAstNodes: TSESTree.TypeNode[] | null = [baseTypeNode];
  let elemTsTypes: ts.Type[] = [nonNullType];

  const astElems = extractArrayOrTupleElementsAst(baseTypeNode);
  if (astElems !== null) {
    isArray = true;
    targetAstNodes = astElems;
    elemTsTypes = astElems.flatMap((astElem) => {
      const tsElem = ctx.parserServices.esTreeNodeToTSNodeMap.get(astElem);
      return ts.isTypeNode(tsElem)
        ? [
            ctx.checker.getNonNullableType(
              ctx.checker.getTypeFromTypeNode(tsElem),
            ),
          ]
        : [];
    });
  } else if (ctx.checker.isTupleType(nonNullType)) {
    isArray = true;
    targetAstNodes = null;
    elemTsTypes = (
      isTypeReference(nonNullType)
        ? ctx.checker.getTypeArguments(nonNullType)
        : []
    ).map((item) => ctx.checker.getNonNullableType(item));
  } else if (
    ctx.checker.isArrayType(nonNullType) ||
    nonNullType.symbol?.name === "ReadonlyArray"
  ) {
    isArray = true;
    targetAstNodes = null;
    const rawElem =
      (isTypeReference(nonNullType)
        ? ctx.checker.getTypeArguments(nonNullType)[0]
        : undefined) ??
      ctx.checker.getIndexTypeOfType(nonNullType, ts.IndexKind.Number);
    elemTsTypes = rawElem ? [ctx.checker.getNonNullableType(rawElem)] : [];
  }

  const targets: EmbeddedTargetClass[] = [];
  const seenSymbols = new Set<ts.Symbol>();
  const seenTexts = new Set<string>();
  const pushTarget = (entry: EmbeddedTargetClass) => {
    if (entry.symbol) {
      if (seenSymbols.has(entry.symbol)) {
        return;
      }
      seenSymbols.add(entry.symbol);
    } else if (seenTexts.has(entry.text)) {
      return;
    }
    seenTexts.add(entry.text);
    targets.push(entry);
  };

  let resolvedFromAst = false;
  if (targetAstNodes && targetAstNodes.length > 0) {
    const branches = targetAstNodes.flatMap((node) =>
      node.type === AST_NODE_TYPES.TSUnionType
        ? node.types.filter((part) => !isNullishTypeNode(part))
        : isNullishTypeNode(node)
          ? []
          : [node],
    );
    if (
      branches.length > 0 &&
      branches.every((part) => part.type === AST_NODE_TYPES.TSTypeReference)
    ) {
      const candidateTargets: EmbeddedTargetClass[] = [];
      let allDirectClasses = true;
      for (const branch of branches) {
        if (ctx.coreName(branch.typeName) !== null) {
          allDirectClasses = false;
          break;
        }
        const simpleName = ASTUtils.isIdentifier(branch.typeName)
          ? branch.typeName.name
          : null;
        const sym = resolveTargetSymbol(ctx, branch.typeName);
        if (sym && isSymbolFlagSet(sym, ts.SymbolFlags.Class)) {
          candidateTargets.push({
            text: ctx.source.getText(branch.typeName),
            symbol: sym,
            reference: branch.typeName,
            isEmbeddableClass: isEmbeddableDecoratedSymbol(ctx, sym),
          });
        } else if (!sym && simpleName && /^[A-Z]/.test(simpleName)) {
          candidateTargets.push({
            text: simpleName,
            symbol: undefined,
            reference: branch.typeName,
            isEmbeddableClass: false,
          });
        } else {
          allDirectClasses = false;
          break;
        }
      }
      if (allDirectClasses) {
        resolvedFromAst = true;
        for (const item of candidateTargets) {
          pushTarget(item);
        }
      }
    }
  }

  if (!resolvedFromAst && elemTsTypes.length > 0) {
    const parts = elemTsTypes.flatMap((t) => unionConstituents(t));
    if (
      parts.length > 0 &&
      parts.every(
        (part) =>
          part.symbol !== undefined &&
          isSymbolFlagSet(part.symbol, ts.SymbolFlags.Class),
      )
    ) {
      for (const part of parts) {
        const clsSym = part.symbol;
        if (!clsSym) {
          continue;
        }
        const visible = findVisibleClassBinding(ctx, property, clsSym);
        if (!visible) {
          targets.length = 0;
          break;
        }
        pushTarget({
          text: visible.text,
          symbol: clsSym,
          reference: visible.reference,
          isEmbeddableClass: isEmbeddableDecoratedSymbol(ctx, clsSym),
        });
      }
    }
  }

  const allTargetsAreEmbeddable =
    targets.length > 0 && targets.every((target) => target.isEmbeddableClass);
  const hasPolymorphicDiscriminator =
    targets.length <= 1 ||
    targets.every((target) =>
      hasEmbeddableDiscriminatorColumn(ctx, target.symbol),
    );
  const canSynthesizeTargetThunk =
    allTargetsAreEmbeddable && hasPolymorphicDiscriminator;

  return {
    isNullable,
    isArray,
    targets,
    elementTsType: elemTsTypes.length === 1 ? elemTsTypes[0] : undefined,
    allTargetsAreEmbeddable,
    canSynthesizeTargetThunk,
  };
}
