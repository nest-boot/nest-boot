import { statSync } from "node:fs";
import { basename, resolve } from "node:path";

import type { TSESLint } from "@typescript-eslint/utils";

/** Configurable module definitions belong to an existing module with the same stem. */
export const moduleDefinitionSibling: TSESLint.RuleModule<"missing"> = {
  meta: {
    type: "problem",
    schema: [],
    messages: { missing: "Place this module definition beside {{module}}." },
  },
  create(context) {
    return {
      Program(node) {
        const moduleFile = resolve(
          context.cwd,
          context.physicalFilename,
        ).replace(/\.module-definition\.ts$/, ".module.ts");
        if (!statSync(moduleFile, { throwIfNoEntry: false })?.isFile()) {
          context.report({
            node,
            messageId: "missing",
            data: { module: basename(moduleFile) },
          });
        }
      },
    };
  },
};
