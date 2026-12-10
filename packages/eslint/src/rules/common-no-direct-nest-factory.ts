import { join } from "node:path";

import { createRule } from "../utils/createRule.js";
import { findEnclosingPackage } from "../utils/imports.js";
import { restrictedNamedImports } from "../utils/restricted-named-imports.js";

export default createRule<[], "useNestBootFactory">({
  name: "common-no-direct-nest-factory",
  meta: {
    type: "problem",
    docs: {
      description: "require importing NestFactory from @nest-boot/common",
      recommended: true,
    },
    schema: [],
    messages: {
      useNestBootFactory:
        'Use NestFactory from "@nest-boot/common" or repl from "@nest-boot/repl" to enforce one Nest application per process.',
    },
  },
  create(context) {
    const pkg = findEnclosingPackage(context.physicalFilename);
    if (
      pkg?.name === "@nest-boot/common" &&
      join(pkg.dir, "src/nest.factory.ts") === context.physicalFilename
    ) {
      return {};
    }
    return restrictedNamedImports(
      context,
      [
        "@nestjs/core",
        "@nestjs/core/index",
        "@nestjs/core/index.js",
        "@nestjs/core/repl",
        "@nestjs/core/repl/index",
        "@nestjs/core/repl/index.js",
        "@nestjs/core/repl/repl",
        "@nestjs/core/repl/repl.js",
        "@nestjs/core/nest-factory",
        "@nestjs/core/nest-factory.js",
      ],
      ["NestFactory", "NestFactoryStatic", "repl"],
      "useNestBootFactory",
    );
  },
});
