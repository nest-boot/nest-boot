import { importX } from "eslint-plugin-import-x";

import { withProjectResolution } from "./project-resolution.js";

const rule = importX.rules["no-cycle"];

export const noRuntimeCycle: typeof rule = {
  meta: {
    ...rule.meta,
    type: "problem",
    schema: rule.meta.schema,
    defaultOptions: [{ ignoreExternal: true }],
  },
  create(context) {
    const listeners = rule.create(withProjectResolution(context));

    // Import-x skips type-only edges while traversing files. Its starting
    // listener also needs to skip a type-only re-export in the linted file.
    return {
      ...listeners,
      ExportAllDeclaration(node) {
        if (node.exportKind !== "type") {
          listeners.ExportAllDeclaration?.(node);
        }
      },
      ExportNamedDeclaration(node) {
        const typeOnly =
          node.exportKind === "type" ||
          (node.specifiers.length > 0 &&
            node.specifiers.every(
              (specifier) => specifier.exportKind === "type",
            ));
        if (!typeOnly) {
          listeners.ExportNamedDeclaration?.(node);
        }
      },
    };
  },
};
