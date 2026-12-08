import {
  AST_NODE_TYPES,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";

import { createRule } from "../utils/createRule.js";
import {
  type ClassNode,
  DATABASE_MODULE,
  extendsDatabaseClass,
  findEntityDecorator,
  findImportedCallDecorator,
  findObjectProperty,
  getOptionalParserServices,
  isBoundImportedSymbol,
  isOwnDatabaseClass,
  unwrapExpression,
} from "../utils/database.js";
import {
  resolveCanonicalClassSymbol,
  resolveReferencedClassName,
} from "../utils/database-repository.js";

const validIdentifierPattern =
  /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u;

/**
 * Finds the explicit entity type argument passed to `EntityRepository<T>` on a class heritage
 * expression or nested `mixinLoadBy(...)` call chain.
 * @param node - Repository class node.
 * @param source - ESLint source code for scope lookup.
 * @param filename - Current file path.
 * @returns The first explicit type argument passed to `EntityRepository`, or null.
 */
function findEntityRepositoryTypeArgument(
  node: ClassNode,
  source: Readonly<TSESLint.SourceCode>,
  filename: string,
): TSESTree.TypeNode | null {
  if (!node.superClass) {
    return null;
  }

  const root = unwrapExpression(node.superClass);
  if (
    isBoundImportedSymbol(
      source,
      root,
      DATABASE_MODULE,
      "EntityRepository",
      filename,
    )
  ) {
    return node.superTypeArguments?.params.at(0) ?? null;
  }

  let current: TSESTree.Expression | undefined = node.superClass;
  const visited = new Set<TSESTree.Node>();
  while (current && !visited.has(current)) {
    visited.add(current);
    if (current.type === AST_NODE_TYPES.TSInstantiationExpression) {
      if (
        isBoundImportedSymbol(
          source,
          unwrapExpression(current.expression),
          DATABASE_MODULE,
          "EntityRepository",
          filename,
        )
      ) {
        return current.typeArguments.params.at(0) ?? null;
      }
      current = current.expression;
      continue;
    }
    const unwrapped = unwrapExpression(current);
    if (unwrapped.type === AST_NODE_TYPES.CallExpression) {
      const firstArg = unwrapped.arguments.at(0);
      if (firstArg && firstArg.type !== AST_NODE_TYPES.SpreadElement) {
        current = firstArg;
        continue;
      }
    }
    break;
  }

  return null;
}

export default createRule<
  [],
  | "noEntityRepositoryOption"
  | "missingDecorator"
  | "missingBaseClass"
  | "noInjectable"
  | "repositoryName"
  | "mismatchedEntityType"
>({
  name: "database-repository-definition",
  meta: {
    type: "problem",
    docs: {
      description:
        "enforce @Repository(Entity), EntityRepository inheritance, and naming conventions on custom repository classes",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [],
    messages: {
      noEntityRepositoryOption:
        'Bind custom repositories with "@Repository(Entity)" instead of "@Entity({ repository })".',
      missingDecorator:
        'Decorate concrete EntityRepository subclasses with "@Repository(Entity)".',
      missingBaseClass:
        'Classes decorated with "@Repository" must extend "EntityRepository" from "@nest-boot/database".',
      noInjectable:
        'Remove "@Injectable()" from repository classes; register them via "DatabaseModule.forFeature({ repositories })" instead.',
      repositoryName:
        'Repository for "{{entityName}}" must be named "{{expectedName}}".',
      mismatchedEntityType:
        'EntityRepository type argument "{{actualName}}" must match @Repository entity "{{expectedName}}".',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);

    const checkClass = (node: ClassNode): void => {
      const entityDecorator = findEntityDecorator(
        node,
        source,
        context.filename,
      );
      if (entityDecorator) {
        for (const arg of entityDecorator.call.arguments) {
          if (arg.type !== AST_NODE_TYPES.ObjectExpression) {
            continue;
          }
          const repositoryOption = findObjectProperty(
            arg,
            "repository",
            source,
          );
          if (repositoryOption) {
            context.report({
              node: repositoryOption,
              messageId: "noEntityRepositoryOption",
            });
          }
        }
      }

      if (isOwnDatabaseClass(node, context.filename, "EntityRepository")) {
        return;
      }

      const repositoryDecorator = findImportedCallDecorator(
        node,
        source,
        DATABASE_MODULE,
        "Repository",
        context.filename,
      );
      const extendsEntityRepo = extendsDatabaseClass(
        node.superClass,
        source,
        context.filename,
        services,
        "EntityRepository",
      );

      if (!repositoryDecorator && !extendsEntityRepo) {
        return;
      }

      if (extendsEntityRepo && !node.abstract && !repositoryDecorator) {
        context.report({
          node: node.id ?? node,
          messageId: "missingDecorator",
        });
      }

      if (repositoryDecorator && !extendsEntityRepo) {
        context.report({
          node: node.id ?? node,
          messageId: "missingBaseClass",
        });
      }

      for (const decorator of node.decorators) {
        const target =
          decorator.expression.type === AST_NODE_TYPES.CallExpression
            ? decorator.expression.callee
            : decorator.expression;
        if (
          isBoundImportedSymbol(
            source,
            target,
            "@nestjs/common",
            "Injectable",
            context.filename,
          )
        ) {
          context.report({
            node: decorator,
            messageId: "noInjectable",
          });
        }
      }

      if (!repositoryDecorator) {
        return;
      }

      const entityArg = repositoryDecorator.call.arguments.at(0);
      if (!entityArg || entityArg.type === AST_NODE_TYPES.SpreadElement) {
        return;
      }

      const entityName = resolveReferencedClassName(
        entityArg,
        source,
        services,
      );
      if (!entityName) {
        return;
      }

      const expectedName = `${entityName}Repository`;
      if (
        validIdentifierPattern.test(expectedName) &&
        node.id?.name !== expectedName
      ) {
        context.report({
          node: node.id ?? node,
          messageId: "repositoryName",
          data: { entityName, expectedName },
        });
      }

      const typeArg = findEntityRepositoryTypeArgument(
        node,
        source,
        context.filename,
      );
      if (typeArg?.type !== AST_NODE_TYPES.TSTypeReference) {
        return;
      }

      const entitySymbol = resolveCanonicalClassSymbol(entityArg, services);
      const typeArgSymbol = resolveCanonicalClassSymbol(
        typeArg.typeName,
        services,
      );
      const actualName =
        typeArgSymbol?.name ??
        resolveReferencedClassName(typeArg.typeName, source, services);

      if (entitySymbol && typeArgSymbol) {
        if (typeArgSymbol !== entitySymbol) {
          context.report({
            node: typeArg,
            messageId: "mismatchedEntityType",
            data: {
              actualName: actualName ?? source.getText(typeArg),
              expectedName: entityName,
            },
          });
        }
        return;
      }

      if (actualName && actualName !== entityName) {
        context.report({
          node: typeArg,
          messageId: "mismatchedEntityType",
          data: { actualName, expectedName: entityName },
        });
      }
    };

    return {
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
    };
  },
});
