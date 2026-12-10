import { fileURLToPath } from "node:url";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./common-no-direct-nest-factory.js";

new RuleTester().run("common-no-direct-nest-factory", rule, {
  valid: [
    'import { NestFactory } from "@nest-boot/common";',
    'import * as core from "@nestjs/core"; void core.ModuleRef;',
    {
      code: 'import { NestFactory } from "@nestjs/core";',
      filename: fileURLToPath(
        new URL("../../../common/src/nest.factory.ts", import.meta.url),
      ),
    },
  ],
  invalid: [
    'import { ModuleRef, NestFactory as bootstrap } from "@nestjs/core";',
    'export { NestFactory } from "@nestjs/core/index.js";',
    'import { NestFactoryStatic } from "@nestjs/core/nest-factory.js";',
    'import * as core from "@nestjs/core"; void core.NestFactory;',
    'const { NestFactory } = await import("@nestjs/core");',
    'const { repl } = await import("@nestjs/core/repl");',
    'import { repl } from "@nestjs/core";',
    'export * from "@nestjs/core";',
  ].map((code) => ({
    code,
    errors: [{ messageId: "useNestBootFactory" as const }],
  })),
});
