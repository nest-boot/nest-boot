import { basename } from "node:path";

import {
  AST_NODE_TYPES as AST,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";

import {
  hasImportedDecorator,
  importedReferenceName,
} from "../structure/imported-reference.js";

/** Require the Nest builder to supply a library module's root registration. */
export const configurableModule: TSESLint.RuleModule<
  "builder" | "definitionOnly" | "base" | "delegate"
> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      builder:
        'Export ConfigurableModuleClass from new ConfigurableModuleBuilder().setClassMethodName("forRoot").build() imported from "@nest-boot/common".',
      definitionOnly:
        "Keep only the exported builder result in this file. Move independent constants to {{constants}}.",
      base: "Extend ConfigurableModuleClass from {{definition}} to define {{method}}.",
      delegate: "Delegate {{method}} to super.{{method}}().",
    },
  },
  create(context) {
    const { sourceCode } = context;
    if (context.filename.endsWith(".module-definition.ts")) {
      const builderDeclarations = new Set<TSESTree.VariableDeclarator>();
      return {
        "ExportNamedDeclaration > VariableDeclaration > VariableDeclarator"(
          node: TSESTree.VariableDeclarator,
        ) {
          if (
            node.id.type !== AST.ObjectPattern ||
            !node.id.properties.some(
              (property) =>
                property.type === AST.Property &&
                !property.computed &&
                property.key.type === AST.Identifier &&
                property.key.name === "ConfigurableModuleClass" &&
                property.value.type === AST.Identifier &&
                property.value.name === "ConfigurableModuleClass",
            )
          ) {
            return;
          }
          const call = node.init;
          if (
            call?.type !== AST.CallExpression ||
            call.callee.type !== AST.MemberExpression ||
            call.callee.property.type !== AST.Identifier ||
            call.callee.property.name !== "build" ||
            call.callee.computed
          ) {
            return;
          }
          let receiver = call.callee.object;
          let method: TSESTree.CallExpressionArgument | undefined;
          while (
            receiver.type === AST.CallExpression &&
            receiver.callee.type === AST.MemberExpression
          ) {
            const member = receiver.callee;
            if (
              !method &&
              !member.computed &&
              member.property.type === AST.Identifier &&
              member.property.name === "setClassMethodName"
            ) {
              method = receiver.arguments[0];
            }
            receiver = member.object;
          }
          if (
            method?.type === AST.Literal &&
            method.value === "forRoot" &&
            receiver.type === AST.NewExpression &&
            importedReferenceName(
              receiver.callee,
              sourceCode,
              "@nest-boot/common",
            ) === "ConfigurableModuleBuilder"
          ) {
            builderDeclarations.add(node);
          }
        },
        "Program:exit"(node) {
          if (builderDeclarations.size === 0) {
            context.report({ node, messageId: "builder" });
          }
          const constants = basename(context.filename).replace(
            ".module-definition.ts",
            ".constants.ts",
          );
          for (const statement of node.body) {
            if (statement.type === AST.ImportDeclaration) {
              continue;
            }
            const declaration =
              statement.type === AST.ExportNamedDeclaration &&
              statement.declaration;
            if (
              declaration &&
              declaration.type === AST.VariableDeclaration &&
              declaration.declarations.every((item) =>
                builderDeclarations.has(item),
              )
            ) {
              continue;
            }
            context.report({
              node: statement,
              messageId: "definitionOnly",
              data: { constants },
            });
          }
        },
      };
    }

    const definition =
      "./" + basename(context.filename, ".module.ts") + ".module-definition.js";
    const delegates = new Set<TSESTree.Node>();
    return {
      'CallExpression[callee.object.type="Super"]'(
        node: TSESTree.CallExpression,
      ) {
        const method = sourceCode
          .getAncestors(node)
          .findLast((parent) => parent.type === AST.MethodDefinition);
        if (
          method?.key.type === AST.Identifier &&
          node.callee.type === AST.MemberExpression &&
          !node.callee.computed &&
          node.callee.property.type === AST.Identifier &&
          method.key.name === node.callee.property.name
        ) {
          delegates.add(method);
        }
      },
      "MethodDefinition[static=true][key.name=/^forRoot(Async)?$/]:exit"(
        node: TSESTree.MethodDefinition,
      ) {
        const module = node.parent.parent;
        if (
          node.key.type !== AST.Identifier ||
          module.type !== AST.ClassDeclaration ||
          !hasImportedDecorator(module, sourceCode, "@nestjs/common", "Module")
        ) {
          return;
        }
        if (
          !module.superClass ||
          importedReferenceName(module.superClass, sourceCode, definition) !==
            "ConfigurableModuleClass"
        ) {
          context.report({
            node: node.key,
            messageId: "base",
            data: { definition, method: node.key.name },
          });
        } else if (!delegates.has(node)) {
          context.report({
            node: node.key,
            messageId: "delegate",
            data: { method: node.key.name },
          });
        }
      },
    };
  },
};
