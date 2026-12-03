import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
} from "@typescript-eslint/utils";

import { importedReferenceName } from "../structure/imported-reference.js";
import { resolveConstExpression } from "../structure/resolve-const-expression.js";

export const noDatabaseModuleReexport: TSESLint.RuleModule<"reexport"> = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      reexport:
        "Export the domain's own providers. Modules that need database access should import DatabaseModule directly or register their own feature.",
    },
  },
  create({ sourceCode, report }) {
    return {
      Decorator({ expression: call }) {
        if (
          call.type !== AST_NODE_TYPES.CallExpression ||
          importedReferenceName(call.callee, sourceCode, "@nestjs/common") !==
            "Module"
        ) {
          return;
        }
        const metadata = call.arguments[0];
        if (metadata?.type !== AST_NODE_TYPES.ObjectExpression) {
          return;
        }
        for (const prop of metadata.properties) {
          if (
            prop.type !== AST_NODE_TYPES.Property ||
            ASTUtils.getPropertyName(prop) !== "exports" ||
            (prop.value.type !== AST_NODE_TYPES.ArrayExpression &&
              prop.value.type !== AST_NODE_TYPES.Identifier)
          ) {
            continue;
          }
          const exported = resolveConstExpression(prop.value, sourceCode);
          if (exported.type !== AST_NODE_TYPES.ArrayExpression) {
            continue;
          }
          const entries = [...exported.elements];
          const visited = new Set([exported]);
          for (const entry of entries) {
            if (entry?.type === AST_NODE_TYPES.SpreadElement) {
              const array = resolveConstExpression(entry.argument, sourceCode);
              if (
                array.type === AST_NODE_TYPES.ArrayExpression &&
                !visited.has(array)
              ) {
                visited.add(array);
                for (const element of array.elements) {
                  entries.push(element);
                }
              }
              continue;
            }
            if (!entry) {
              continue;
            }
            const value = resolveConstExpression(entry, sourceCode);
            const reference =
              value.type === AST_NODE_TYPES.CallExpression &&
              value.callee.type === AST_NODE_TYPES.MemberExpression &&
              [
                "forRoot",
                "forRootAsync",
                "forFeature",
                "forFeatureAsync",
              ].includes(ASTUtils.getPropertyName(value.callee) ?? "")
                ? value.callee.object
                : value;
            if (
              importedReferenceName(
                reference,
                sourceCode,
                "@nest-boot/database",
              ) === "DatabaseModule"
            ) {
              report({ node: entry, messageId: "reexport" });
            }
          }
        }
      },
    };
  },
};
