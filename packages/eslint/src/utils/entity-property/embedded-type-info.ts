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
  symbol: ts.Symbol;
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
  const tsNode = ctx.parserServices.esTreeNodeToTSNodeMap.get(node);
  const raw = ctx.checker.getSymbolAtLocation(tsNode);
  return raw && isSymbolFlagSet(raw, ts.SymbolFlags.Alias)
    ? ctx.checker.getAliasedSymbol(raw)
    : raw;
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
 * @returns True when polymorphic discriminator metadata is present on the hierarchy.
 */
function hasEmbeddableDiscriminatorColumn(
  ctx: EntityPropertyContext,
  symbol: ts.Symbol,
): boolean {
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

  const classType = ctx.checker.getDeclaredTypeOfSymbol(
    symbol,
  ) as ts.InterfaceType;
  return ctx.checker.getBaseTypes(classType).some((base) => {
    const baseSym = base.getSymbol();
    return (
      baseSym !== undefined &&
      isSymbolFlagSet(baseSym, ts.SymbolFlags.Class) &&
      hasEmbeddableDiscriminatorColumn(ctx, baseSym)
    );
  });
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
    return node.elementTypes.map((elem) =>
      elem.type === AST_NODE_TYPES.TSNamedTupleMember ? elem.elementType : elem,
    );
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
 * Unwraps outer union nullability and `@mikro-orm/core` type wrappers (`Opt`, `Ref`, etc.) from a property.
 * @param ctx - Entity property context.
 * @param property - Class property AST node.
 * @param wrapperNames - `@mikro-orm/core` generic wrapper names to unwrap.
 * @returns Unwrapped base type node (if any) and combined nullability flag.
 */
export function unwrapPropertyTypeNode(
  ctx: EntityPropertyContext,
  property: TSESTree.PropertyDefinition,
  wrapperNames: ReadonlySet<string>,
): { baseTypeNode: TSESTree.TypeNode | null; isNullable: boolean } {
  let isNullable =
    property.optional ||
    (property.value?.type === AST_NODE_TYPES.Literal &&
      property.value.value === null);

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
      if (nonNullish.length <= 1) {
        baseTypeNode = nonNullish[0] ?? null;
        if (baseTypeNode) {
          continue;
        }
      }
      break;
    }
    if (
      baseTypeNode.type === AST_NODE_TYPES.TSTypeReference &&
      wrapperNames.has(ctx.coreName(baseTypeNode.typeName) ?? "") &&
      baseTypeNode.typeArguments?.params[0]
    ) {
      baseTypeNode = baseTypeNode.typeArguments.params[0];
      continue;
    }
    break;
  }

  if (
    !isNullable &&
    baseTypeNode &&
    hasResolvedNullishType(ctx, baseTypeNode)
  ) {
    isNullable = true;
  }

  return { baseTypeNode, isNullable };
}

const EMBEDDED_WRAPPER_TYPES = new Set(["Opt"]);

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
  const { baseTypeNode, isNullable } = unwrapPropertyTypeNode(
    ctx,
    property,
    EMBEDDED_WRAPPER_TYPES,
  );

  if (
    baseTypeNode?.type === AST_NODE_TYPES.TSTypeReference &&
    (ctx.coreName(baseTypeNode.typeName) === "Collection" ||
      ctx.coreName(baseTypeNode.typeName) === "Ref")
  ) {
    return null;
  }

  if (!baseTypeNode) {
    if (property.value?.type === AST_NODE_TYPES.NewExpression) {
      const callee = property.value.callee;
      if (ASTUtils.isIdentifier(callee)) {
        const sym = resolveTargetSymbol(ctx, callee);
        const isEmbeddableClass = isEmbeddableDecoratedSymbol(ctx, sym);
        return sym
          ? {
              isNullable,
              isArray: false,
              targets: [
                {
                  text: callee.name,
                  symbol: sym,
                  reference: callee,
                  isEmbeddableClass,
                },
              ],
              allTargetsAreEmbeddable: isEmbeddableClass,
              canSynthesizeTargetThunk: isEmbeddableClass,
            }
          : null;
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

  const rawType = ctx.parserServices.getTypeAtLocation(baseTypeNode);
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
    elemTsTypes = astElems.map((astElem) =>
      ctx.checker.getNonNullableType(
        ctx.parserServices.getTypeAtLocation(astElem),
      ),
    );
  } else if (
    isTypeReference(nonNullType) &&
    (ctx.checker.isTupleType(nonNullType) ||
      ctx.checker.isArrayType(nonNullType) ||
      nonNullType.symbol?.name === "ReadonlyArray")
  ) {
    isArray = true;
    targetAstNodes = null;
    elemTsTypes = ctx.checker
      .getTypeArguments(nonNullType)
      .map((item) => ctx.checker.getNonNullableType(item));
  }

  const targets: EmbeddedTargetClass[] = [];
  const seenSymbols = new Set<ts.Symbol>();
  const pushTarget = (entry: EmbeddedTargetClass) => {
    if (seenSymbols.has(entry.symbol)) {
      return;
    }
    seenSymbols.add(entry.symbol);
    targets.push(entry);
  };

  let resolvedFromAst = false;
  if (targetAstNodes && targetAstNodes.length > 0) {
    const branches = targetAstNodes.flatMap<TSESTree.TypeNode>((node) =>
      node.type === AST_NODE_TYPES.TSUnionType
        ? node.types.filter((part) => !isNullishTypeNode(part))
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
        const sym = resolveTargetSymbol(ctx, branch.typeName);
        if (sym && isSymbolFlagSet(sym, ts.SymbolFlags.Class)) {
          candidateTargets.push({
            text: ctx.source.getText(branch.typeName),
            symbol: sym,
            reference: branch.typeName,
            isEmbeddableClass: isEmbeddableDecoratedSymbol(ctx, sym),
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
    const partSymbols = parts.map((part) => part.symbol);
    if (
      partSymbols.length > 0 &&
      partSymbols.every(
        (sym): sym is ts.Symbol =>
          sym !== undefined && isSymbolFlagSet(sym, ts.SymbolFlags.Class),
      )
    ) {
      for (const clsSym of partSymbols) {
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
