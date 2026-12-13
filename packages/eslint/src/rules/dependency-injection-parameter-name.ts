import {
  AST_NODE_TYPES,
  ESLintUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import * as ts from "typescript";

import { createRule } from "../utils/createRule.js";
import { getImportedName } from "../utils/imports.js";

const providerModules = [
  "@nestjs/common",
  "@nestjs/graphql",
  "@nest-boot/graphql",
  "@nestjs/bullmq",
  "@nest-boot/command",
];
const providerDecorators = new Set([
  "Injectable",
  "Controller",
  "Resolver",
  "Module",
  "Catch",
  "Processor",
  "Command",
]);
const queueProviderDecorators = new Set(["Queue", "Job", "Processor"]);
const ormInjectionModules = ["@mikro-orm/nestjs", "@nest-boot/database"];
const injectionModules = ["@nestjs/common", ...ormInjectionModules];
const injectionDecorators = new Set([
  "Inject",
  "InjectEntityManager",
  "InjectMikroORM",
]);

export default createRule<
  [{ aliases?: Record<string, string> }],
  "parameterName"
>({
  name: "dependency-injection-parameter-name",
  meta: {
    type: "suggestion",
    defaultOptions: [{}],
    docs: {
      description:
        "require injected constructor parameter names to match their classes",
      recommended: true,
      requiresTypeChecking: true,
    },
    schema: [
      {
        type: "object",
        properties: {
          aliases: {
            type: "object",
            description:
              "Map dependency names in the current file to custom parameter names.",
            additionalProperties: {
              type: "string",
              pattern: "^[$_A-Za-z][$_A-Za-z0-9]*$",
            },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      parameterName:
        'Injected "{{className}}" must use the parameter name "{{expectedName}}".',
    },
  },
  create(context, [{ aliases = {} }]) {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();

    const hasDecorator = (
      decorators: readonly TSESTree.Decorator[],
      modules: string[],
      names: ReadonlySet<string>,
    ) =>
      decorators.some(({ expression }) => {
        const target =
          expression.type === AST_NODE_TYPES.CallExpression
            ? expression.callee
            : expression;
        const name = getImportedName(context.sourceCode, modules, target);
        return name !== null && names.has(name);
      });

    const getClassName = (node: ts.Node) =>
      checker
        .getTypeAtLocation(node)
        .getSymbol()
        ?.declarations?.find(ts.isClassLike)?.name?.text;

    const checkClass = (
      node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
    ) => {
      const declaration = services.esTreeNodeToTSNodeMap.get(node);
      const constructor = declaration.members.findLast(
        ts.isConstructorDeclaration,
      );
      if (!constructor) {
        return;
      }
      const provider =
        hasDecorator(node.decorators, providerModules, providerDecorators) ||
        hasDecorator(
          node.decorators,
          ["@nest-boot/queue"],
          queueProviderDecorators,
        );
      for (const parameter of constructor.parameters) {
        if (!parameter.type || !ts.isIdentifier(parameter.name)) {
          continue;
        }
        const decorators = (ts.getDecorators(parameter) ?? []).map(
          (decorator) =>
            services.tsNodeToESTreeNodeMap.get<TSESTree.Decorator>(decorator),
        );
        if (
          !provider &&
          !hasDecorator(decorators, injectionModules, injectionDecorators)
        ) {
          continue;
        }
        const hasContextualOrmToken = decorators.some(({ expression }) => {
          if (expression.type !== AST_NODE_TYPES.CallExpression) {
            return false;
          }
          const name = getImportedName(
            context.sourceCode,
            ormInjectionModules,
            expression.callee,
          );
          return (
            (name === "InjectEntityManager" || name === "InjectMikroORM") &&
            expression.arguments.length > 0
          );
        });
        if (hasContextualOrmToken) {
          continue;
        }
        const inject = decorators.find(
          ({ expression }) =>
            expression.type === AST_NODE_TYPES.CallExpression &&
            getImportedName(
              context.sourceCode,
              "@nestjs/common",
              expression.callee,
            ) === "Inject",
        );
        const token =
          inject?.expression.type === AST_NODE_TYPES.CallExpression &&
          inject.expression.arguments[0];
        const tokenNode = token
          ? services.esTreeNodeToTSNodeMap.get(token)
          : undefined;
        const tokenClassName =
          tokenNode &&
          checker.getTypeAtLocation(tokenNode).getConstructSignatures().length >
            0
            ? getClassName(tokenNode)
            : undefined;
        if (tokenNode && !tokenClassName) {
          continue;
        }
        const type = tokenNode ?? parameter.type;
        const className = tokenClassName ?? getClassName(parameter.type);
        if (!className) {
          continue;
        }
        const typeReference = ts.isTypeReferenceNode(type)
          ? type.typeName
          : type;
        const dependencyName =
          ts.isIdentifier(typeReference) &&
          checker
            .getSymbolAtLocation(typeReference)
            ?.declarations?.some(
              (declaration) =>
                ts.isImportSpecifier(declaration) ||
                ts.isImportClause(declaration) ||
                ts.isImportEqualsDeclaration(declaration),
            )
            ? typeReference.text
            : className;
        const expectedName = Object.hasOwn(aliases, dependencyName)
          ? aliases[dependencyName]
          : dependencyName.replace(/^[A-Z]+(?=[A-Z][a-z])|^[A-Z]+/, (prefix) =>
              prefix.toLowerCase(),
            );
        if (parameter.name.text !== expectedName) {
          context.report({
            node: services.tsNodeToESTreeNodeMap.get(parameter.name),
            messageId: "parameterName",
            data: { className: dependencyName, expectedName },
          });
        }
      }
    };

    return { ClassDeclaration: checkClass, ClassExpression: checkClass };
  },
});
