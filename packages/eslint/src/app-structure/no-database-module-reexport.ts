import {
  AST_NODE_TYPES,
  ASTUtils,
  type TSESLint,
} from "@typescript-eslint/utils";

import { importedReferenceName } from "../structure/imported-reference.js";
import { collectNestModuleExports } from "./module-exports.js";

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
      Decorator(decorator) {
        for (const { entry, value } of collectNestModuleExports(
          decorator,
          sourceCode,
        )) {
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
      },
    };
  },
};
