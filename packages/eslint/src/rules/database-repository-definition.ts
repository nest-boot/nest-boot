import {
  AST_NODE_TYPES,
  ASTUtils,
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
  mikroOrmMethodOwner,
  resolveCanonicalClassSymbol,
  resolveReferencedClassName,
} from "../utils/database-repository.js";

// These static keys participate in Nest's custom provider classification and wiring.
const providerKeys = new Set([
  "provide",
  "inject",
  "useFactory",
  "useClass",
  "useValue",
  "useExisting",
]);

const validIdentifierPattern =
  /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u;

/**
 * Finds the explicit entity type argument passed to `EntityRepository<T>` on a class heritage
 * expression or nested repository wrapper calls.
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
  | "preferEm"
  | "injectEntityManager"
  | "noEntityRepositoryOption"
  | "missingDecorator"
  | "missingBaseClass"
  | "noInjectable"
  | "noConstructor"
  | "noPropertyInjection"
  | "reservedStatic"
  | "repositoryName"
  | "mismatchedEntityType"
>({
  name: "database-repository-definition",
  meta: {
    type: "problem",
    docs: {
      description:
        "enforce repository naming, entity binding, and MikroORM-managed construction",
      recommended: true,
      requiresTypeChecking: true,
    },
    fixable: "code",
    schema: [],
    messages: {
      preferEm: 'Use "this.em" inside the repository.',
      injectEntityManager:
        'Inject "EntityManager" in the service instead of calling "repository.getEntityManager()".',
      noEntityRepositoryOption:
        '"@Entity({ repository })" bypasses Nest provider registration. Remove the repository option and annotate the repository class with "@Repository(Entity)".',
      missingDecorator:
        'This concrete repository lacks a factory for Nest. Add "@Repository(Entity)" from "@nest-boot/database" to the class.',
      missingBaseClass:
        '"@Repository(Entity)" requires the Nest Boot repository API. Extend "EntityRepository<Entity>" from "@nest-boot/database".',
      noInjectable:
        '"@Injectable()" is redundant because "@Repository(Entity)" provides a Nest factory. Remove "@Injectable()" and list the class in module providers.',
      noConstructor:
        "MikroORM controls repository construction. Remove the constructor and inject dependencies into the owning service.",
      noPropertyInjection:
        '"@{{decorator}}()" has no effect on this property because MikroORM creates the repository. Move the injection to the owning service.',
      reservedStatic:
        '"@Repository(Entity)" reserves static "{{name}}" for Nest provider registration. Rename this member.',
      repositoryName:
        'Repository names must match their entity. Rename the repository for "{{entityName}}" to "{{expectedName}}".',
      mismatchedEntityType:
        '"EntityRepository<{{actualName}}>" disagrees with the runtime binding "@Repository({{expectedName}})". Use "EntityRepository<{{expectedName}}>" to match it.',
    },
  },
  create(context) {
    const source = context.sourceCode;
    const services = getOptionalParserServices(source);

    const isNestDecorator = (decorator: TSESTree.Decorator, name: string) => {
      const { expression } = decorator;
      const target =
        expression.type === AST_NODE_TYPES.CallExpression
          ? expression.callee
          : expression;
      return isBoundImportedSymbol(
        source,
        target,
        "@nestjs/common",
        name,
        context.filename,
      );
    };

    const checkMembers = (node: ClassNode) => {
      for (const member of node.body.body) {
        if (!("key" in member)) {
          continue;
        }

        if (
          member.type === AST_NODE_TYPES.MethodDefinition &&
          member.kind === "constructor"
        ) {
          context.report({ node: member.key, messageId: "noConstructor" });
          continue;
        }

        if (
          member.static &&
          member.key.type !== AST_NODE_TYPES.PrivateIdentifier
        ) {
          const name =
            !member.computed && ASTUtils.isIdentifier(member.key)
              ? member.key.name
              : ASTUtils.getStringIfConstant(
                  member.key,
                  source.getScope(member),
                );
          if (name && providerKeys.has(name)) {
            context.report({
              node: member.key,
              messageId: "reservedStatic",
              data: { name },
            });
          }
        }

        for (const decorator of member.decorators) {
          const name = ["Inject", "Optional"].find((key) =>
            isNestDecorator(decorator, key),
          );
          if (name) {
            context.report({
              node: decorator,
              messageId: "noPropertyInjection",
              data: { decorator: name },
            });
          }
        }
      }
    };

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
        if (isNestDecorator(decorator, "Injectable")) {
          context.report({
            node: decorator,
            messageId: "noInjectable",
          });
        }
      }

      checkMembers(node);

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

      const mismatched =
        entitySymbol && typeArgSymbol
          ? typeArgSymbol !== entitySymbol
          : actualName && actualName !== entityName;
      if (mismatched) {
        context.report({
          node: typeArg,
          messageId: "mismatchedEntityType",
          data: {
            actualName: source.getText(typeArg),
            expectedName: source.getText(entityArg),
          },
        });
      }
    };

    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          !services ||
          callee.type !== AST_NODE_TYPES.MemberExpression ||
          callee.object.type === AST_NODE_TYPES.Super ||
          ASTUtils.getPropertyName(callee, source.getScope(callee)) !==
            "getEntityManager"
        ) {
          return;
        }
        const call = services.esTreeNodeToTSNodeMap.get(node);
        const owner = mikroOrmMethodOwner(
          services.checker.getResolvedSignature(call)?.declaration,
        );
        if (!owner?.endsWith("EntityRepository")) {
          return;
        }
        const internal =
          callee.object.type === AST_NODE_TYPES.ThisExpression &&
          source
            .getAncestors(node)
            .some((ancestor) => ancestor.type === AST_NODE_TYPES.ClassBody);
        context.report({
          node,
          messageId: internal ? "preferEm" : "injectEntityManager",
          fix: (fixer) =>
            internal && source.getText(node) === "this.getEntityManager()"
              ? fixer.replaceText(node, "this.em")
              : null,
        });
      },
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
    };
  },
});
