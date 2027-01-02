import { basename } from "node:path";

import {
  AST_NODE_TYPES,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { upperFirst } from "lodash-es";

import { classRole } from "../structure/class-role.js";
import {
  collectLocalExports,
  declarationBinding,
} from "../structure/declaration-binding.js";
import { hasImportedDecorator } from "../structure/imported-reference.js";
import {
  entryDirectories,
  mastraDirectories,
  queueDirectories,
} from "../structure/role-directories.js";
import { toKebabCase } from "../structure/to-kebab-case.js";

const providerDirectories = {
  ...entryDirectories,
  ...mastraDirectories,
  ...queueDirectories,
  repository: "repositories",
  service: "services",
};

type FunctionNode =
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.ArrowFunctionExpression;

/** Library entry points may re-export symbols. Their defining files own the declarations. */
export const libraryDeclarations: TSESLint.RuleModule<
  "location" | "single" | "name" | "missing" | "providerName"
> = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      providerName: "Use a class name ending in {{suffix}} for this provider.",
      location: "Declare {{name}} in {{path}}.",
      single:
        "Declare one top-level implementation per file. Move {{name}} to its own file.",
      name: "Give the utility function a camelCase name matching its file.",
      missing: "Define the utility function matching this filename.",
    },
  },
  create(context) {
    const filename = basename(context.filename);
    const isModuleFile =
      filename.endsWith(".module.ts") ||
      filename.endsWith(".module-definition.ts");
    const localExports = collectLocalExports(context.sourceCode.ast);

    /**
     * Checks whether a top-level declaration matches its expected role filename.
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
      const base = toKebabCase(stem);
      const expected = role ? `${base}.${role}.ts` : `${base}.ts`;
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

    /**
     * Matches each top-level class to its provider, model or plain class file.
     * @param node - Class declaration or bound class expression.
     * @param name - Class name, including the variable name of an anonymous class.
     */
    function checkClass(
      node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
      name: string,
    ): void {
      const decorated = (source: string, decorator: string) =>
        hasImportedDecorator(node, context.sourceCode, source, decorator);
      const graphql = "@nest-boot/graphql";
      const fileRole = filename.split(".").at(-2) ?? "";
      const inferred = classRole(
        node,
        name,
        context.sourceCode,
        filename,
        fileRole,
      );
      const role = inferred ?? fileRole;
      if (Object.hasOwn(providerDirectories, role)) {
        const suffix = upperFirst(role);
        if (!name.endsWith(suffix)) {
          context.report({
            node,
            messageId: "providerName",
            data: { suffix },
          });
        } else {
          check(
            node,
            name,
            role,
            providerDirectories[role as keyof typeof providerDirectories],
            suffix,
          );
        }
      } else if (role === "entity") {
        check(node, name, "entity", "entities", "Entity");
      } else if (role === "embeddable") {
        check(node, name, "embeddable", "embeddables", "Embeddable");
      } else if (name.endsWith("Dto")) {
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
      } else if (filename.split(".").length === 2) {
        check(node, name, "", "");
      }
    }

    /**
     * Validates a primary standalone function against its expected role and filename.
     * @param node - Function node to inspect.
     * @param name - Resolved function name.
     */
    function checkPrimaryFunction(node: FunctionNode, name: string): void {
      const role = filename.split(".").at(-2) ?? "";
      if (/^[A-Z]/.test(name)) {
        if (role === "decorator" || role === "factory") {
          check(
            node,
            name,
            role,
            role === "decorator" ? "decorators" : "factories",
          );
          return;
        }
        if (
          Object.hasOwn(mastraDirectories, role) &&
          name.endsWith(upperFirst(role))
        ) {
          check(
            node,
            name,
            role,
            mastraDirectories[role as keyof typeof mastraDirectories],
            upperFirst(role),
          );
          return;
        }
      }
      if (!/^[a-z][A-Za-z0-9]*$/.test(name)) {
        context.report({ node, messageId: "name" });
        return;
      }
      check(node, name, "util", "utils");
    }

    let primaryImplementations = 0;
    let exportedFunctions = 0;
    const privateFunctions: { node: FunctionNode; name: string }[] = [];

    /**
     * Checks the file owning a standalone class or function implementation.
     * @param node - Implementation to place.
     */
    function implementation(
      node: TSESTree.ClassDeclaration | TSESTree.ClassExpression | FunctionNode,
    ): void {
      const { name, topLevel, exported } = declarationBinding(
        node,
        localExports,
      );
      if (!topLevel) {
        return;
      }
      if (
        node.type === AST_NODE_TYPES.ClassDeclaration ||
        node.type === AST_NODE_TYPES.ClassExpression
      ) {
        primaryImplementations++;
        if (primaryImplementations > 1) {
          context.report({ node, messageId: "single", data: { name } });
        }
        checkClass(node, node.id?.name ?? name);
        return;
      }
      if (!exported && !isModuleFile) {
        privateFunctions.push({ node, name });
        return;
      }
      primaryImplementations++;
      if (exported) {
        exportedFunctions++;
      }
      if (primaryImplementations > 1) {
        context.report({ node, messageId: "single", data: { name } });
      }
      checkPrimaryFunction(node, name);
    }

    return {
      FunctionDeclaration: implementation,
      FunctionExpression: implementation,
      ArrowFunctionExpression: implementation,
      ClassDeclaration: implementation,
      ClassExpression: implementation,
      "Program:exit"(node) {
        if (primaryImplementations === 0) {
          for (const [index, helper] of privateFunctions.entries()) {
            if (index > 0) {
              context.report({
                node: helper.node,
                messageId: "single",
                data: { name: helper.name },
              });
            }
            checkPrimaryFunction(helper.node, helper.name);
          }
        }
        if (exportedFunctions === 0 && filename.endsWith(".util.ts")) {
          context.report({ node, messageId: "missing" });
        }
      },
      Program(program) {
        const values = new Set<string>();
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
          }
        }
      },
    };
  },
};
