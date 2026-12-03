import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { Scope, type SourceCode } from "@typescript-eslint/utils/ts-eslint";
import { isSymbolFlagSet } from "ts-api-utils";
import * as ts from "typescript";

import { resolveConstExpression } from "../structure/resolve-const-expression.js";
import { createRule } from "../utils/createRule.js";
import {
  collectLeafTypes,
  DATABASE_MODULE,
  extendsDatabaseClass,
  findImportedCallDecorator,
  findObjectProperty,
  getOptionalParserServices,
  isBoundImportedSymbol,
  resolveCanonicalClassSymbol,
  resolveReferencedClassName,
  typeInheritsDatabaseClass,
} from "../utils/database.js";
import { getSymbolOriginName } from "../utils/imports.js";

interface ResolvedTargetEntity {
  repositoryName: string;
  entityName: string | null;
  entitySymbol: ts.Symbol | null;
  entityVariable: Scope.Variable | null;
}

/**
 * Checks whether a TypeScript AST decorator on an external class refers to `@Repository`
 * from `@nest-boot/database`.
 * @param decorator - TypeScript decorator node.
 * @param sourceFile - Source file containing the decorated class.
 * @param checker - TypeScript type checker.
 * @returns Matching decorator call expression, or null.
 */
function findTsRepositoryDecoratorCall(
  decorator: ts.Decorator,
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
): ts.CallExpression | null {
  if (!ts.isCallExpression(decorator.expression)) {
    return null;
  }
  const callee = decorator.expression.expression;
  const symbol = checker.getSymbolAtLocation(callee);
  if (symbol) {
    const resolved = isSymbolFlagSet(symbol, ts.SymbolFlags.Alias)
      ? checker.getAliasedSymbol(symbol)
      : symbol;
    if (getSymbolOriginName(resolved, DATABASE_MODULE) === "Repository") {
      return decorator.expression;
    }
  }

  for (const statement of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== DATABASE_MODULE
    ) {
      continue;
    }
    const bindings = statement.importClause?.namedBindings;
    if (!bindings) {
      continue;
    }
    if (
      ts.isNamedImports(bindings) &&
      ts.isIdentifier(callee) &&
      bindings.elements.some(
        (element) =>
          (element.propertyName ?? element.name).text === "Repository" &&
          element.name.text === callee.text,
      )
    ) {
      return decorator.expression;
    }
    if (
      ts.isNamespaceImport(bindings) &&
      ts.isPropertyAccessExpression(callee) &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === bindings.name.text &&
      callee.name.text === "Repository"
    ) {
      return decorator.expression;
    }
  }
  return null;
}

/**
 * Extracts the entity symbol from a repository type's `load(idOrEntity)` signature as a
 * fallback when compiled `.d.ts` files do not retain decorators.
 * @param returnType - Constructed repository instance type.
 * @param checker - TypeScript type checker.
 * @param contextNode - Declaration node used for member type lookup.
 * @returns Canonical target entity symbol, or null.
 */
function extractEntitySymbolFromLoadMethod(
  returnType: ts.Type,
  checker: ts.TypeChecker,
  contextNode: ts.Node,
): ts.Symbol | null {
  const loadSymbol = returnType.getProperty("load");
  if (!loadSymbol) {
    return null;
  }
  const loadType = checker.getTypeOfSymbolAtLocation(loadSymbol, contextNode);
  const paramSymbol = loadType.getCallSignatures().at(0)?.getParameters().at(0);
  if (!paramSymbol) {
    return null;
  }
  const paramType = checker.getTypeOfSymbolAtLocation(paramSymbol, contextNode);
  for (const leaf of collectLeafTypes(paramType)) {
    const sym = leaf.getSymbol();
    if (!sym || sym.name === "BaseEntity") {
      continue;
    }
    if (sym.getDeclarations()?.some(ts.isClassLike)) {
      return sym;
    }
  }
  return null;
}

/**
 * Resolves the `Scope.Variable` for a simple identifier reference.
 * @param expr - AST expression.
 * @param source - ESLint source code for scope lookup.
 * @returns Bound variable, or null.
 */
function resolveIdentifierVariable(
  expr: TSESTree.Expression,
  source: Readonly<SourceCode>,
): Scope.Variable | null {
  return ASTUtils.isIdentifier(expr)
    ? ASTUtils.findVariable(source.getScope(expr), expr)
    : null;
}

export default createRule<[], "noProviderRegistration" | "redundantEntity">({
  name: "database-repository-registration",
  meta: {
    type: "problem",
    docs: {
      description:
        "disallow registering EntityRepository classes in @Module providers and remove redundant entities covered by DatabaseModule.forFeature repositories",
      recommended: true,
      requiresTypeChecking: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      noProviderRegistration:
        'Register "{{name}}" via "DatabaseModule.forFeature({ repositories: [{{name}}] })" instead of "@Module({ providers })".',
      redundantEntity:
        'Remove redundant entity "{{entityName}}"; "{{repositoryName}}" in "repositories" already registers it.',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);

    const isRepositoryTarget = (expr: TSESTree.Expression): boolean => {
      const resolved = resolveConstExpression(expr, source);
      if (
        isBoundImportedSymbol(
          source,
          resolved,
          DATABASE_MODULE,
          "EntityRepository",
          context.filename,
        )
      ) {
        return true;
      }

      const variable = resolveIdentifierVariable(resolved, source);
      for (const def of variable?.defs ?? []) {
        if (def.type !== Scope.DefinitionType.ClassName) {
          continue;
        }
        if (
          findImportedCallDecorator(
            def.node,
            source,
            DATABASE_MODULE,
            "Repository",
            context.filename,
          ) ||
          extendsDatabaseClass(
            def.node.superClass,
            source,
            context.filename,
            services,
            "EntityRepository",
          )
        ) {
          return true;
        }
      }

      if (services) {
        const tsNode = services.esTreeNodeToTSNodeMap.get(resolved);
        const exprType = services.checker.getTypeAtLocation(tsNode);
        if (
          typeInheritsDatabaseClass(
            exprType,
            services.checker,
            "EntityRepository",
          )
        ) {
          return true;
        }
        const classSym = resolveCanonicalClassSymbol(resolved, services);
        const classDecl = classSym
          ?.getDeclarations()
          ?.find(ts.isClassDeclaration);
        if (classDecl) {
          const declSource = classDecl.getSourceFile();
          const hasRepoDecorator = (ts.getDecorators(classDecl) ?? []).some(
            (dec) =>
              findTsRepositoryDecoratorCall(
                dec,
                declSource,
                services.checker,
              ) !== null,
          );
          if (hasRepoDecorator) {
            return true;
          }
        }
      }

      return false;
    };

    const resolveTargetEntityFromRepository = (
      expr: TSESTree.Expression,
    ): ResolvedTargetEntity | null => {
      const resolved = resolveConstExpression(expr, source);
      const repositoryName =
        resolveReferencedClassName(resolved, source, services) ??
        source.getText(expr);

      const variable = resolveIdentifierVariable(resolved, source);
      for (const def of variable?.defs ?? []) {
        if (def.type !== Scope.DefinitionType.ClassName) {
          continue;
        }
        const repoDecorator = findImportedCallDecorator(
          def.node,
          source,
          DATABASE_MODULE,
          "Repository",
          context.filename,
        );
        const arg = repoDecorator?.call.arguments.at(0);
        if (arg && arg.type !== AST_NODE_TYPES.SpreadElement) {
          return {
            repositoryName,
            entityName: resolveReferencedClassName(arg, source, services),
            entitySymbol: resolveCanonicalClassSymbol(arg, services),
            entityVariable: resolveIdentifierVariable(arg, source),
          };
        }
      }

      if (!services) {
        return null;
      }

      const { checker, esTreeNodeToTSNodeMap } = services;
      const classSym = resolveCanonicalClassSymbol(resolved, services);
      const classDecl = classSym
        ?.getDeclarations()
        ?.find(ts.isClassDeclaration);
      if (classDecl) {
        const declSource = classDecl.getSourceFile();
        for (const decorator of ts.getDecorators(classDecl) ?? []) {
          const call = findTsRepositoryDecoratorCall(
            decorator,
            declSource,
            checker,
          );
          const arg = call?.arguments.at(0);
          if (!arg) {
            continue;
          }
          const rawSym = checker.getSymbolAtLocation(arg);
          const aliasedSym =
            rawSym && isSymbolFlagSet(rawSym, ts.SymbolFlags.Alias)
              ? checker.getAliasedSymbol(rawSym)
              : rawSym;
          const entitySymbol = aliasedSym
            ?.getDeclarations()
            ?.some(ts.isClassLike)
            ? aliasedSym
            : null;
          const entityName =
            entitySymbol?.name ?? (ts.isIdentifier(arg) ? arg.text : null);
          return {
            repositoryName,
            entityName,
            entitySymbol,
            entityVariable: null,
          };
        }
      }

      const tsNode = esTreeNodeToTSNodeMap.get(resolved);
      const repoType = checker.getTypeAtLocation(tsNode);
      for (const sig of repoType.getConstructSignatures()) {
        const entitySymbol = extractEntitySymbolFromLoadMethod(
          sig.getReturnType(),
          checker,
          tsNode,
        );
        if (entitySymbol) {
          return {
            repositoryName,
            entityName: entitySymbol.name,
            entitySymbol,
            entityVariable: null,
          };
        }
      }

      return null;
    };

    const hasCommentsInRange = (range: [number, number]): boolean =>
      source.ast.comments.some(
        (comment) =>
          comment.range[0] >= range[0] && comment.range[0] < range[1],
      );

    return {
      Decorator({ expression: call }) {
        if (
          call.type !== AST_NODE_TYPES.CallExpression ||
          !isBoundImportedSymbol(
            source,
            call.callee,
            "@nestjs/common",
            "Module",
            context.filename,
          )
        ) {
          return;
        }

        const metadata = call.arguments.at(0);
        if (metadata?.type !== AST_NODE_TYPES.ObjectExpression) {
          return;
        }

        const providersProp = findObjectProperty(metadata, "providers", source);
        if (providersProp?.value.type !== AST_NODE_TYPES.ArrayExpression) {
          return;
        }

        for (const entry of providersProp.value.elements) {
          if (!entry || entry.type === AST_NODE_TYPES.SpreadElement) {
            continue;
          }
          let targetNode: TSESTree.Expression | null = entry;
          if (entry.type === AST_NODE_TYPES.ObjectExpression) {
            targetNode =
              findObjectProperty(entry, "useClass", source)?.value ?? null;
          }
          if (!targetNode || !isRepositoryTarget(targetNode)) {
            continue;
          }
          const name =
            resolveReferencedClassName(
              resolveConstExpression(targetNode, source),
              source,
              services,
            ) ?? source.getText(targetNode);
          context.report({
            node: targetNode,
            messageId: "noProviderRegistration",
            data: { name },
          });
        }
      },

      CallExpression(node) {
        if (
          node.callee.type !== AST_NODE_TYPES.MemberExpression ||
          ASTUtils.getPropertyName(
            node.callee,
            source.getScope(node.callee),
          ) !== "forFeature" ||
          !isBoundImportedSymbol(
            source,
            node.callee.object,
            DATABASE_MODULE,
            "DatabaseModule",
            context.filename,
          )
        ) {
          return;
        }

        const optionsObj = node.arguments.at(0);
        if (optionsObj?.type !== AST_NODE_TYPES.ObjectExpression) {
          return;
        }

        const entitiesProp = findObjectProperty(optionsObj, "entities", source);
        const repositoriesProp = findObjectProperty(
          optionsObj,
          "repositories",
          source,
        );
        if (
          entitiesProp?.value.type !== AST_NODE_TYPES.ArrayExpression ||
          repositoriesProp?.value.type !== AST_NODE_TYPES.ArrayExpression
        ) {
          return;
        }

        const coveredTargets = repositoriesProp.value.elements
          .filter(
            (entry): entry is TSESTree.Expression =>
              entry !== null && entry.type !== AST_NODE_TYPES.SpreadElement,
          )
          .map(resolveTargetEntityFromRepository)
          .filter((target): target is ResolvedTargetEntity => target !== null);

        if (coveredTargets.length === 0) {
          return;
        }

        const entitiesArray = entitiesProp.value;
        const redundantMatches: {
          entry: TSESTree.Expression;
          entityName: string;
          repositoryName: string;
        }[] = [];

        for (const entityEntry of entitiesArray.elements) {
          if (
            !entityEntry ||
            entityEntry.type === AST_NODE_TYPES.SpreadElement
          ) {
            continue;
          }

          const resolvedEntity = resolveConstExpression(entityEntry, source);
          const entitySymbol = resolveCanonicalClassSymbol(
            resolvedEntity,
            services,
          );
          const entityVariable = resolveIdentifierVariable(
            resolvedEntity,
            source,
          );
          const entityName =
            entitySymbol?.name ??
            resolveReferencedClassName(resolvedEntity, source, services);

          const matchedRepo = coveredTargets.find((target) => {
            if (target.entitySymbol && entitySymbol) {
              return target.entitySymbol === entitySymbol;
            }
            if (target.entityVariable && entityVariable) {
              return target.entityVariable === entityVariable;
            }
            return (
              target.entityName !== null &&
              entityName !== null &&
              target.entityName === entityName
            );
          });

          if (matchedRepo) {
            redundantMatches.push({
              entry: entityEntry,
              entityName: entityName ?? source.getText(entityEntry),
              repositoryName: matchedRepo.repositoryName,
            });
          }
        }

        const removeEntireProperty =
          redundantMatches.length === entitiesArray.elements.length;

        const fixEntireEntitiesProperty = (
          fixer: TSESLint.RuleFixer,
        ): TSESLint.RuleFix | null => {
          const before = source.getTokenBefore(entitiesProp);
          const after = source.getTokenAfter(entitiesProp);
          let range: [number, number] | null = null;
          if (after?.value === ",") {
            const nextCodeToken = source.getTokenAfter(after);
            if (nextCodeToken?.value === "}") {
              range =
                before?.value === ","
                  ? [before.range[0], entitiesProp.range[1]]
                  : [entitiesProp.range[0], after.range[1]];
            } else {
              const nextTokenOrComment = source.getTokenAfter(after, {
                includeComments: true,
              });
              range = [
                entitiesProp.range[0],
                nextTokenOrComment?.range[0] ?? after.range[1],
              ];
            }
          } else if (before?.value === ",") {
            range = [before.range[0], entitiesProp.range[1]];
          }
          if (!range || hasCommentsInRange(range)) {
            return null;
          }
          return fixer.removeRange(range);
        };

        for (const [index, match] of redundantMatches.entries()) {
          context.report({
            node: match.entry,
            messageId: "redundantEntity",
            data: {
              entityName: match.entityName,
              repositoryName: match.repositoryName,
            },
            fix(fixer): TSESLint.RuleFix | null {
              if (removeEntireProperty) {
                return index === 0 ? fixEntireEntitiesProperty(fixer) : null;
              }

              const before = source.getTokenBefore(match.entry);
              const after = source.getTokenAfter(match.entry);
              if (
                !before ||
                !after ||
                !["[", ","].includes(before.value) ||
                ![",", "]"].includes(after.value)
              ) {
                return null;
              }
              const range: [number, number] =
                before.value === ","
                  ? [before.range[0], match.entry.range[1]]
                  : [
                      match.entry.range[0],
                      source.getTokenAfter(after, { includeComments: true })
                        ?.range[0] ?? after.range[1],
                    ];
              if (hasCommentsInRange(range)) {
                return null;
              }
              return fixer.removeRange(range);
            },
          });
        }
      },
    };
  },
});
