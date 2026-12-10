import { createRule } from "../utils/createRule.js";
import { findEnclosingPackage } from "../utils/imports.js";
import { restrictedNamedImports } from "../utils/restricted-named-imports.js";

export default createRule<[], "useNestBootLogger">({
  name: "logger-no-direct-nestjs-import",
  meta: {
    type: "problem",
    docs: {
      description:
        "require importing Logger from @nest-boot/logger instead of @nestjs/common",
      recommended: false,
    },
    schema: [],
    messages: {
      useNestBootLogger:
        'Import "Logger" (and "LoggerModule") from "@nest-boot/logger" instead of "@nestjs/common" so logs correlate with RequestContext.',
    },
  },
  create(context) {
    if (
      findEnclosingPackage(context.physicalFilename)?.name ===
      "@nest-boot/logger"
    ) {
      return {};
    }

    return restrictedNamedImports(
      context,
      ["@nestjs/common"],
      ["Logger"],
      "useNestBootLogger",
    );
  },
});
