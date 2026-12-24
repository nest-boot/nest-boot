import { basename } from "node:path";

import type { TSESLint } from "@typescript-eslint/utils";

import { fromKebabCase } from "../structure/from-kebab-case.js";
import { hasImportedDecorator } from "../structure/imported-reference.js";
import { toKebabCase } from "../structure/to-kebab-case.js";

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
    const expected = `${fromKebabCase(domain, true)}Module`;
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
        const match = /^([A-Z][a-zA-Z0-9]*)Module$/.exec(node.id?.name ?? "");
        if (!match || toKebabCase(match[1]) !== domain) {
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
