import { fileURLToPath } from "node:url";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./logger-no-direct-nestjs-import.js";

const ruleTester = new RuleTester();

ruleTester.run("logger-no-direct-nestjs-import", rule, {
  valid: [
    {
      code: 'import { Logger } from "@nestjs/common"; export { Logger };',
      filename: fileURLToPath(
        new URL("../../../logger/src/logger.ts", import.meta.url),
      ),
    },
    'import { Logger, LoggerModule } from "@nest-boot/logger";',
    'import { Injectable, Module, type LoggerService } from "@nestjs/common";',
    'import * as nestCommon from "@nestjs/common"; export const InjectableDecorator = nestCommon.Injectable;',
    'const { Injectable } = await import("@nestjs/common"); export { Injectable };',
    'void import("@nestjs/common").then(({ Injectable }) => Injectable);',
    'void import("@nestjs/common").then((ns) => ns.Injectable);',
    'type Service = import("@nestjs/common").LoggerService;',
  ],
  invalid: [
    {
      code: 'import { Injectable, Logger } from "@nestjs/common";',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'import { "Logger" as NestLogger } from "@nestjs/common";',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'import type { Logger } from "@nestjs/common";',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'export { Logger as NestLogger } from "@nestjs/common";',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'export * from "@nestjs/common";',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'export * as nestCommon from "@nestjs/common";',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'import * as nestCommon from "@nestjs/common"; const logger = new nestCommon.Logger("App");',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'import * as nestCommon from "@nestjs/common"; type AppLogger = nestCommon.Logger;',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'import * as nestCommon from "@nestjs/common"; const { Logger } = nestCommon;',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'import nestCommon = require("@nestjs/common"); const logger = new nestCommon.Logger("App");',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'const { Logger } = await import("@nestjs/common"); export { Logger };',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: "const { Logger } = await import(`@nestjs/common`); export { Logger };",
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'const NestLogger = (await import("@nestjs/common")).Logger; export { NestLogger };',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'const nestCommon = await import("@nestjs/common"); const logger = new nestCommon.Logger("App"); export { logger };',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'void import("@nestjs/common").then(({ Logger }) => new Logger("App"));',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'void import("@nestjs/common").then((ns) => new ns.Logger("App"));',
      errors: [{ messageId: "useNestBootLogger" }],
    },
    {
      code: 'type AppLogger = import("@nestjs/common").Logger;',
      errors: [{ messageId: "useNestBootLogger" }],
    },
  ],
});
