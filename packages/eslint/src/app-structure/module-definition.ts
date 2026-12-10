import { basename } from "node:path";

import type { TSESLint } from "@typescript-eslint/utils";

import { hasImportedDecorator } from "../structure/imported-reference.js";

export const moduleDefinition: TSESLint.RuleModule<
  "location" | "name" | "missing"
> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      location:
        "Place the module in src/app/<domain>/<domain>.module.ts or src/app/app.module.ts.",
      name: "Name the Nest module class {{expected}}.",
      missing: "Declare the Nest module {{expected}} in this file.",
    },
  },
  create(context) {
    const filename = basename(context.filename);
    if (!filename.endsWith(".module.ts")) {
      return {
        ClassDeclaration(node) {
          if (
            hasImportedDecorator(
              node,
              context.sourceCode,
              "@nestjs/common",
              "Module",
            )
          ) {
            context.report({ node, messageId: "location" });
          }
        },
      };
    }

    const domain = filename.slice(0, -".module.ts".length);
    const expected =
      domain.replace(/(?:^|-)(\w)/g, (_match, letter: string) =>
        letter.toUpperCase(),
      ) + "Module";
    let foundModule = false;

    return {
      ClassDeclaration(node) {
        if (
          !hasImportedDecorator(
            node,
            context.sourceCode,
            "@nestjs/common",
            "Module",
          )
        ) {
          return;
        }
        foundModule = true;
        if (node.id?.name !== expected) {
          context.report({
            node: node.id ?? node,
            messageId: "name",
            data: { expected },
          });
        }
      },
      "Program:exit"(node) {
        if (!foundModule) {
          context.report({ node, messageId: "missing", data: { expected } });
        }
      },
    };
  },
};
