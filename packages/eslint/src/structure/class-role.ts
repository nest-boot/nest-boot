import {
  AST_NODE_TYPES,
  type TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import { upperFirst } from "lodash-es";

import {
  hasImportedDecorator,
  importedReferenceName,
} from "./imported-reference.js";
import { mastraDirectories } from "./role-directories.js";
import { toKebabCase } from "./to-kebab-case.js";

const mastraRolesByBase = new Map(
  Object.keys(mastraDirectories).map((role) => [
    `Base${upperFirst(role)}`,
    role,
  ]),
);

/**
 * Infers the file role from the class and its decorators.
 * @param node - Class being classified.
 * @param name - Class name.
 * @param sourceCode - Source used to resolve decorator imports.
 * @param filename - Basename of the file.
 * @param fileRole - Role declared by the file suffix.
 * @returns The class role when a specific convention applies.
 */
export function classRole(
  node: TSESTree.ClassDeclaration | TSESTree.ClassExpression,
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
  if (
    decorated("@mikro-orm/decorators/legacy", "Embeddable") ||
    decorated("@mikro-orm/decorators/es", "Embeddable")
  ) {
    return "embeddable";
  }
  if (decorated("@nest-boot/database", "Repository")) {
    return "repository";
  }
  if (
    node.implements.some(
      ({ expression }) =>
        importedReferenceName(expression, sourceCode, (specifier) =>
          specifier.startsWith("@mikro-orm/"),
        ) === "EventSubscriber",
    )
  ) {
    return "subscriber";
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
  if (decorated("@nest-boot/queue", "Job")) {
    return "job";
  }
  if (decorated("@nest-boot/queue", "Queue")) {
    return "queue";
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
  if (fileRole === "entity" && filename === toKebabCase(name) + ".entity.ts") {
    return "entity";
  }
  if (
    fileRole === "embeddable" &&
    filename === toKebabCase(name) + ".embeddable.ts"
  ) {
    return "embeddable";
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
  if (name.endsWith("Repository") && fileRole === "repository") {
    return "repository";
  }
  if (name.endsWith("Subscriber") && fileRole === "subscriber") {
    return "subscriber";
  }
  // Subclasses can extend an application-specific Mastra provider.
  if (Object.hasOwn(mastraDirectories, fileRole)) {
    return fileRole;
  }
}
