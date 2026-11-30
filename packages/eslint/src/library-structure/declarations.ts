import { basename } from "node:path";

import {
  AST_NODE_TYPES,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { kebabCase } from "lodash-es";

import { hasImportedDecorator } from "../structure/imported-reference.js";

/** Library entry points may re-export symbols. Their defining files own the declarations. */
export const libraryDeclarations: TSESLint.RuleModule<"location"> = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: { location: "Declare {{name}} in {{path}}." },
  },
  create(context) {
    const filename = basename(context.filename);
    /**
     *
     * @param node - Top-level declaration to report.
     * @param name - Local declaration name.
     * @param role - Expected filename extension.
     * @param directory - Directory used for this role in diagnostics.
     * @param suffix - Class name suffix already expressed by the file extension.
     */
    function check(
      node: TSESTree.Node,
      name: string,
      role: string,
      directory: string,
      suffix = "",
    ) {
      const stem =
        suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
      // Keep the established spellings used by package and module names.
      const basename = kebabCase(
        stem.replaceAll("GraphQL", "Graphql").replaceAll("OAuth", "Oauth"),
      ).replace(/\bi-18-n\b/g, "i18n");
      const expected = `${basename}.${role}.ts`;
      if (filename !== expected) {
        context.report({
          node,
          messageId: "location",
          data: {
            name,
            path: directory ? `${directory}/${expected}` : expected,
          },
        });
      }
    }
    return {
      Program(program) {
        const values = new Set<string>();
        const localExports = new Set<string>();
        for (const statement of program.body) {
          // A merged type and value (such as a permission enum object) share a defining file.
          const declaration =
            statement.type === AST_NODE_TYPES.ExportNamedDeclaration
              ? statement.declaration
              : statement;
          if (declaration?.type === AST_NODE_TYPES.VariableDeclaration) {
            for (const { id } of declaration.declarations) {
              if (id.type === AST_NODE_TYPES.Identifier) {
                values.add(id.name);
              }
            }
          }
          if (
            statement.type === AST_NODE_TYPES.ExportNamedDeclaration &&
            !statement.source
          ) {
            for (const specifier of statement.specifiers) {
              if (specifier.local.type === AST_NODE_TYPES.Identifier) {
                localExports.add(specifier.local.name);
              }
            }
          }
        }
        for (const statement of program.body) {
          const exported =
            statement.type === AST_NODE_TYPES.ExportNamedDeclaration ||
            statement.type === AST_NODE_TYPES.ExportDefaultDeclaration;
          const node = exported ? statement.declaration : statement;
          if (!node) {
            continue;
          }
          if (node.type === AST_NODE_TYPES.TSEnumDeclaration) {
            check(node, node.id.name, "enum", "enums");
          } else if (
            node.type === AST_NODE_TYPES.TSInterfaceDeclaration &&
            (exported || localExports.has(node.id.name))
          ) {
            check(node, node.id.name, "interface", "interfaces");
          } else if (
            node.type === AST_NODE_TYPES.TSTypeAliasDeclaration &&
            (exported || localExports.has(node.id.name)) &&
            !values.has(node.id.name)
          ) {
            check(node, node.id.name, "type", "types");
          } else if (node.type === AST_NODE_TYPES.ClassDeclaration && node.id) {
            const name = node.id.name;
            const decorated = (source: string, decorator: string) =>
              hasImportedDecorator(node, context.sourceCode, source, decorator);
            const graphql = "@nest-boot/graphql";
            if (name.endsWith("Dto")) {
              check(node, name, "dto", "dtos", "Dto");
            } else if (decorated(graphql, "InterfaceType")) {
              check(node, name, "interface", "interfaces");
            } else if (decorated("@nestjs/common", "Module")) {
              check(node, name, "module", "", "Module");
            } else if (decorated(graphql, "InputType")) {
              check(node, name, "input", "dtos", "Input");
            } else if (decorated(graphql, "ArgsType")) {
              check(node, name, "args", "dtos", "Args");
            } else if (
              decorated(graphql, "ObjectType") &&
              !["Entity", "Embeddable"].some(
                (d) =>
                  decorated("@mikro-orm/decorators/legacy", d) ||
                  decorated("@mikro-orm/decorators/es", d),
              )
            ) {
              if (
                node.superClass &&
                name.endsWith("Connection") &&
                name !== "Connection"
              ) {
                check(node, name, "connection", "dtos", "Connection");
              } else {
                check(node, name, "object", "dtos", "Object");
              }
            }
          } else if (filename.endsWith(".module.ts")) {
            if (node.type === AST_NODE_TYPES.FunctionDeclaration && node.id) {
              check(node, node.id.name, "util", "utils");
            }
            if (node.type === AST_NODE_TYPES.VariableDeclaration) {
              for (const v of node.declarations) {
                if (
                  v.id.type === AST_NODE_TYPES.Identifier &&
                  (v.init?.type === AST_NODE_TYPES.ArrowFunctionExpression ||
                    v.init?.type === AST_NODE_TYPES.FunctionExpression)
                ) {
                  check(v, v.id.name, "util", "utils");
                }
              }
            }
          }
        }
      },
    };
  },
};
