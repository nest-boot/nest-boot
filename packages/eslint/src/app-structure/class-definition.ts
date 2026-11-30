import { basename } from "node:path";

import {
  AST_NODE_TYPES,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { camelCase, kebabCase, upperFirst } from "lodash-es";

import {
  hasImportedDecorator,
  importedReferenceName,
} from "../structure/imported-reference.js";
import {
  entryDirectories,
  mastraDirectories,
} from "../structure/role-directories.js";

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
  ...Object.entries(mastraDirectories).map(
    ([role, directory]) =>
      [role, { directory, suffix: upperFirst(role) }] as const,
  ),
  ["args", { directory: "dtos", suffix: "Args" }],
  ["connection", { directory: "dtos", suffix: "Connection" }],
  ["entity", { directory: "entities", suffix: "" }],
  ["input", { directory: "dtos", suffix: "Input" }],
  ["object", { directory: "dtos", suffix: "" }],
  ["service", { directory: "services", suffix: "Service" }],
]);

const mastraRolesByBase = new Map(
  Object.keys(mastraDirectories).map((role) => [
    `Base${upperFirst(role)}`,
    role,
  ]),
);

type ClassNode = TSESTree.ClassDeclaration | TSESTree.ClassExpression;
type FunctionNode =
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.ArrowFunctionExpression;

/**
 * Infers the file role from the class and its decorators.
 * @param node - Class being classified.
 * @param name - Class name.
 * @param sourceCode - Source used to resolve decorator imports.
 * @param filename - Basename of the file.
 * @param fileRole - Role declared by the file suffix.
 * @returns The class role when a specific convention applies.
 */
function classRole(
  node: ClassNode,
  name: string,
  sourceCode: Readonly<TSESLint.SourceCode>,
  filename: string,
  fileRole: string,
): string | undefined {
  const decorated = (source: string, decorator: string) =>
    hasImportedDecorator(node, sourceCode, source, decorator);
  const graphql = "@nest-boot/graphql";
  if (
    decorated("@mikro-orm/decorators/legacy", "Entity") ||
    decorated("@mikro-orm/decorators/es", "Entity")
  ) {
    return "entity";
  }
  if (decorated(graphql, "InputType")) {
    return "input";
  }
  if (decorated(graphql, "Resolver")) {
    return "resolver";
  }
  if (decorated("@nestjs/common", "Controller")) {
    return "controller";
  }
  if (decorated("@nest-boot/command", "Command")) {
    return "command";
  }
  if (
    decorated("@nest-boot/queue", "Processor") ||
    decorated("@nestjs/bullmq", "Processor")
  ) {
    return "processor";
  }
  // Schedules are registered by method decorators on otherwise ordinary providers.
  if (
    node.body.body.some(
      (member) =>
        member.type === AST_NODE_TYPES.MethodDefinition &&
        (["Schedule", "Cron", "Interval"].some((name) =>
          hasImportedDecorator(member, sourceCode, "@nest-boot/schedule", name),
        ) ||
          ["Cron", "Interval", "Timeout"].some((name) =>
            hasImportedDecorator(member, sourceCode, "@nestjs/schedule", name),
          )),
    )
  ) {
    return "scheduler";
  }
  const superclass = node.superClass;
  const base =
    superclass?.type === AST_NODE_TYPES.CallExpression
      ? superclass.callee
      : superclass;
  if (base) {
    const imported = importedReferenceName(
      base,
      sourceCode,
      "@nest-boot/mastra",
    );
    const mastraRole = imported && mastraRolesByBase.get(imported);
    if (mastraRole) {
      return mastraRole;
    }
  }
  if (fileRole === "entity" && filename === kebabCase(name) + ".entity.ts") {
    return "entity";
  }
  if (decorated(graphql, "ArgsType")) {
    return "args";
  }
  if (decorated(graphql, "ObjectType")) {
    return node.superClass && name.endsWith("Connection")
      ? "connection"
      : "object";
  }
  if (
    name.endsWith("Service") &&
    (fileRole === "service" || decorated("@nestjs/common", "Injectable"))
  ) {
    return "service";
  }
  // Subclasses can extend an application-specific Mastra provider.
  if (Object.hasOwn(mastraDirectories, fileRole)) {
    return fileRole;
  }
}

// Walk through declaration wrappers, but leave inline callbacks and methods alone.
const declarationWrappers = new Set<AST_NODE_TYPES>([
  AST_NODE_TYPES.TSAsExpression,
  AST_NODE_TYPES.TSSatisfiesExpression,
  AST_NODE_TYPES.TSTypeAssertion,
  AST_NODE_TYPES.TSNonNullExpression,
]);

/**
 * Finds the binding and scope of a standalone declaration.
 * @param node - Class or function to inspect.
 * @returns Its binding name and whether it is declared at the top level.
 */
function binding(node: ClassNode | FunctionNode): {
  name: string;
  topLevel: boolean;
} {
  let declaration: TSESTree.Node = node;
  while (
    declaration.parent &&
    declarationWrappers.has(declaration.parent.type)
  ) {
    declaration = declaration.parent;
  }
  let id: TSESTree.Node | null = "id" in node ? node.id : null;
  if (declaration.parent?.type === AST_NODE_TYPES.VariableDeclarator) {
    id = declaration.parent.id;
    declaration = declaration.parent.parent;
  }
  if (
    declaration.parent?.type === AST_NODE_TYPES.ExportNamedDeclaration ||
    declaration.parent?.type === AST_NODE_TYPES.ExportDefaultDeclaration
  ) {
    declaration = declaration.parent;
  }
  return {
    name: id?.type === AST_NODE_TYPES.Identifier ? id.name : "",
    topLevel: declaration.parent?.type === AST_NODE_TYPES.Program,
  };
}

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
    let foundRole = false;
    let classCount = 0;
    let functionCount = 0;

    /**
     * Checks utility function count and naming.
     * @param node - Function declaration or expression.
     */
    function checkFunction(node: FunctionNode): void {
      const { name, topLevel } = binding(node);
      if (!topLevel) {
        return;
      }
      functionCount++;
      if (classCount || functionCount > 1) {
        context.report({
          node,
          messageId: "single",
          data: { name: name || "this function" },
        });
      }
      if (!/^[a-z][a-zA-Z0-9]*$/.test(name)) {
        context.report({ node, messageId: "utilName" });
        return;
      }
      const expected = kebabCase(name) + ".util.ts";
      if (filename !== expected) {
        context.report({
          node,
          messageId: "utilFile",
          data: { name, filename: expected },
        });
      }
    }

    /**
     * Checks the class name and the corresponding filename.
     * @param node - Class declaration or expression.
     */
    function checkClass(node: ClassNode): void {
      const name = node.id?.name ?? binding(node).name;
      classCount++;
      if (functionCount) {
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
            ? kebabCase(name.slice(0, -suffix.length)) + "." + fileRole + ".ts"
            : kebabCase(name) + ".ts";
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
      const expected = `${kebabCase(stem)}.${role}.ts`;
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
        if (fileRole === "util" && !functionCount) {
          context.report({
            node,
            messageId: "utilMissing",
            data: { name: camelCase(filename.slice(0, -".util.ts".length)) },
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
            name: upperFirst(camelCase(stem)) + definition.suffix,
          },
        });
      },
    };
  },
};
