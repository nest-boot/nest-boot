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
import { fromKebabCase } from "../structure/from-kebab-case.js";
import {
  entryDirectories,
  mastraDirectories,
  queueDirectories,
} from "../structure/role-directories.js";
import { toKebabCase } from "../structure/to-kebab-case.js";

// check-file validates the directory. This rule connects the filename to
// the class declaration, including decorators imported under a local alias.
const roles = new Map<
  string,
  { directory: string; suffix: string; decoratorOptional?: boolean }
>([
  ...Object.entries(entryDirectories).map(
    ([role, directory]) =>
      [
        role,
        {
          directory,
          suffix: upperFirst(role),
          decoratorOptional: role !== "resolver",
        },
      ] as const,
  ),
  ...Object.entries({ ...mastraDirectories, ...queueDirectories }).map(
    ([role, directory]) =>
      [role, { directory, suffix: upperFirst(role) }] as const,
  ),
  ["args", { directory: "dtos", suffix: "Args" }],
  ["connection", { directory: "dtos", suffix: "Connection" }],
  ["embeddable", { directory: "embeddables", suffix: "" }],
  ["entity", { directory: "entities", suffix: "" }],
  ["input", { directory: "dtos", suffix: "Input" }],
  ["object", { directory: "dtos", suffix: "" }],
  ["repository", { directory: "repositories", suffix: "Repository" }],
  ["service", { directory: "services", suffix: "Service" }],
  ["subscriber", { directory: "subscribers", suffix: "Subscriber" }],
]);

type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type FunctionNode =
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.ArrowFunctionExpression;

export const classDefinition: TSESLint.RuleModule<
  | "name"
  | "file"
  | "missing"
  | "single"
  | "utilFile"
  | "utilMissing"
  | "utilName"
  | "classFile"
> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      name: "Use a named PascalCase class{{suffix}} for this {{role}}.",
      file: "Declare {{name}} in {{path}}.",
      missing: "Declare the {{role}} class {{name}} in this file.",
      single:
        "Declare only one class or utility function per file. Move {{name}} to its own file.",
      utilFile: "Declare {{name}} in utils/{{filename}}.",
      utilMissing: "Declare the utility function {{name}} in this file.",
      utilName: "Give the utility function a camelCase name matching its file.",
      classFile: "Declare {{name}} in {{filename}}.",
    },
  },
  create(context) {
    const filename = basename(context.filename);
    const fileRole = filename.split(".").at(-2) ?? "";
    const localExports = collectLocalExports(context.sourceCode.ast);
    let foundRole = false;
    let classCount = 0;
    let exportedFunctionCount = 0;
    const privateFunctions: { node: FunctionNode; name: string }[] = [];

    /**
     * Validates a primary utility function's camelCase name and `utils/<kebab>.util.ts` filename.
     * @param node - Function declaration or expression.
     * @param name - Resolved binding name.
     */
    function validateUtilityFunction(node: FunctionNode, name: string): void {
      if (!/^[a-z][a-zA-Z0-9]*$/.test(name)) {
        context.report({ node, messageId: "utilName" });
        return;
      }
      const expected = toKebabCase(name) + ".util.ts";
      if (filename !== expected) {
        context.report({
          node,
          messageId: "utilFile",
          data: { name, filename: expected },
        });
      }
    }

    /**
     * Checks utility function count, export visibility, and naming.
     * @param node - Function declaration or expression.
     */
    function checkFunction(node: FunctionNode): void {
      const { name, topLevel, exported } = declarationBinding(
        node,
        localExports,
      );
      if (!topLevel) {
        return;
      }
      if (!exported && fileRole !== "module") {
        privateFunctions.push({ node, name });
        return;
      }
      exportedFunctionCount++;
      if (classCount || exportedFunctionCount > 1) {
        context.report({
          node,
          messageId: "single",
          data: { name: name || "this function" },
        });
      }
      validateUtilityFunction(node, name);
    }

    /**
     * Checks the class name and the corresponding filename.
     * @param node - Class declaration or expression.
     */
    function checkClass(node: ClassNode): void {
      const name = node.id?.name ?? declarationBinding(node, localExports).name;
      classCount++;
      if (exportedFunctionCount || classCount > 1) {
        context.report({
          node,
          messageId: "single",
          data: { name: name || "this class" },
        });
      }
      const role = classRole(
        node,
        name,
        context.sourceCode,
        filename,
        fileRole,
      );
      const roleDefinition = role ? roles.get(role) : undefined;
      if (!role || !roleDefinition) {
        const suffix =
          roles.get(fileRole)?.decoratorOptional ||
          fileRole === "dto" ||
          fileRole === "module"
            ? upperFirst(fileRole)
            : "";
        const expected =
          suffix && name.endsWith(suffix)
            ? toKebabCase(name.slice(0, -suffix.length)) +
              "." +
              fileRole +
              ".ts"
            : toKebabCase(name) + ".ts";
        if (!/^[A-Z][a-zA-Z0-9]*$/.test(name)) {
          context.report({
            node,
            messageId: "name",
            data: { role: "implementation", suffix: "" },
          });
        } else if (filename !== expected) {
          context.report({
            node,
            messageId: "classFile",
            data: { name, filename: expected },
          });
        }
        return;
      }
      if (role === fileRole) {
        foundRole = true;
      }

      const { directory, suffix } = roleDefinition;
      const base = node.superClass;
      const baseReference =
        base?.type === AST_NODE_TYPES.MemberExpression ? base.property : base;
      const baseName =
        baseReference?.type === AST_NODE_TYPES.Identifier
          ? baseReference.name
          : baseReference?.type === AST_NODE_TYPES.Literal
            ? baseReference.value
            : undefined;
      if (
        role === "args" &&
        baseName === "ConnectionArgs" &&
        (!name.endsWith("ConnectionArgs") || name === "ConnectionArgs")
      ) {
        context.report({
          node: node.id ?? node,
          messageId: "name",
          data: { role, suffix: " ending in ConnectionArgs" },
        });
        return;
      }
      if (
        !/^[A-Z][a-zA-Z0-9]*$/.test(name) ||
        !name.endsWith(suffix) ||
        name === suffix
      ) {
        context.report({
          node: node.id ?? node,
          messageId: "name",
          data: { role, suffix: suffix ? ` ending in ${suffix}` : "" },
        });
        return;
      }
      const stem = name.slice(0, name.length - suffix.length);
      const expected = `${toKebabCase(stem)}.${role}.ts`;
      if (filename !== expected) {
        context.report({
          node: node.id ?? node,
          messageId: "file",
          data: { name, path: `${directory}/${expected}` },
        });
        return;
      }
    }

    return {
      ClassDeclaration: checkClass,
      ClassExpression: checkClass,
      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
      ArrowFunctionExpression: checkFunction,
      "Program:exit"(node) {
        if (!classCount && !exportedFunctionCount) {
          for (const [index, helper] of privateFunctions.entries()) {
            if (index > 0) {
              context.report({
                node: helper.node,
                messageId: "single",
                data: { name: helper.name || "this function" },
              });
            }
            validateUtilityFunction(helper.node, helper.name);
          }
        }
        if (fileRole === "util" && !exportedFunctionCount) {
          context.report({
            node,
            messageId: "utilMissing",
            data: {
              name: fromKebabCase(filename.slice(0, -".util.ts".length)),
            },
          });
        }
        const definition = roles.get(fileRole);
        if (foundRole || !definition || definition.decoratorOptional) {
          return;
        }
        const stem = filename.slice(0, -`.${fileRole}.ts`.length);
        context.report({
          node,
          messageId: "missing",
          data: {
            role: fileRole,
            name: fromKebabCase(stem, true) + definition.suffix,
          },
        });
      },
    };
  },
};
