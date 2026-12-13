import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import tsParser from "@typescript-eslint/parser";
import { RuleTester } from "@typescript-eslint/rule-tester";
import { ESLint } from "eslint";

import nestBoot from "../index.js";
import rule from "./queue-require-module-import.js";

const setup = `
  import { BaseJob, Job, BaseQueue, Processor, Queue, QueueModule } from "@nest-boot/queue";
  import { Module } from "@nestjs/common";

  @Queue("email")
  class EmailQueue extends BaseQueue {}

  class ChildEmailQueue extends EmailQueue {}

  @Job(EmailQueue)
  class EmailJob extends BaseJob {}
  @Processor(EmailJob)
  class EmailProcessor {}

  class EmailService {}
`;

const typedRuleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: ["*.ts*"],
        defaultProject: "tsconfig.json",
      },
      tsconfigRootDir: path.resolve(import.meta.dirname, "../.."),
    },
  },
});

typedRuleTester.run("queue-require-module-import", rule, {
  valid: [
    `
      ${setup}
      @Module({
        imports: [QueueModule],
        providers: [EmailQueue, EmailProcessor, EmailService],
      })
      class EmailModule {}
    `,
    `
      ${setup}
      @Module({
        imports: [QueueModule.forRoot({ defaultJobOptions: { attempts: 3 } })],
        providers: [EmailQueue],
      })
      class RootQueueModule {}
    `,
    `
      ${setup}
      @Module({
        imports: [QueueModule.forRootAsync({ useFactory: () => ({}) })],
        providers: [{ provide: EmailQueue, useClass: ChildEmailQueue }],
      })
      class AsyncQueueModule {}
    `,
    `
      ${setup}
      const queueImports = [QueueModule];
      @Module({
        imports: [...queueImports],
        providers: [EmailQueue],
      })
      class SpreadImportsModule {}
    `,
    `
      ${setup}
      declare const dynamicImports: any[];
      @Module({
        imports: [...dynamicImports],
        providers: [EmailQueue],
      })
      class OpaqueSpreadImportsModule {}
    `,
    `
      ${setup}
      @Module({
        providers: [
          EmailService,
          { provide: EmailQueue, useValue: {} },
          { provide: "ALIAS", useExisting: EmailQueue },
          { provide: "FACTORY", useFactory: () => ({}) },
        ],
      })
      class NonConstructedQueueModule {}
    `,
  ],
  invalid: [
    {
      code: `
        ${setup}
        @Module({
          providers: [EmailQueue, EmailProcessor],
        })
        class EmailModule {}
      `,
      errors: [
        {
          messageId: "missingQueueModuleImport",
          data: { name: "EmailQueue" },
        },
      ],
    },
    {
      code: `
        ${setup}
        @Module({
          imports: [],
          providers: [ChildEmailQueue],
        })
        class ChildQueueModule {}
      `,
      errors: [
        {
          messageId: "missingQueueModuleImport",
          data: { name: "ChildEmailQueue" },
        },
      ],
    },
    {
      code: `
        ${setup}
        @Module({
          providers: [{ provide: "EMAIL_QUEUE", useClass: EmailQueue }],
        })
        class UseClassQueueModule {}
      `,
      errors: [
        {
          messageId: "missingQueueModuleImport",
          data: { name: "EmailQueue" },
        },
      ],
    },
    {
      code: `
        ${setup}
        const sharedQueues = [EmailQueue];
        @Module({
          providers: [...sharedQueues],
        })
        class SpreadProvidersModule {}
      `,
      errors: [
        {
          messageId: "missingQueueModuleImport",
          data: { name: "EmailQueue" },
        },
      ],
    },
  ],
});

describe("queue-require-module-import cross-file type resolution", () => {
  it("detects imported @Queue() and BaseQueue subclasses across files", async () => {
    const packageRoot = path.resolve(import.meta.dirname, "../..");
    const cwd = mkdtempSync(path.join(packageRoot, ".eslint-queue-import-"));
    try {
      mkdirSync(path.join(cwd, "node_modules/@nest-boot/queue"), {
        recursive: true,
      });
      mkdirSync(path.join(cwd, "node_modules/@nestjs/common"), {
        recursive: true,
      });
      mkdirSync(path.join(cwd, "src"), { recursive: true });

      writeFileSync(
        path.join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      writeFileSync(
        path.join(cwd, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            experimentalDecorators: true,
          },
          include: ["src/**/*.ts"],
        }),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nest-boot/queue/package.json"),
        JSON.stringify({ name: "@nest-boot/queue", types: "./index.d.ts" }),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nest-boot/queue/index.d.ts"),
        [
          "export abstract class BaseQueue { protected _brand?: 'queue'; }",
          "export class QueueModule {}",
          "export function Queue(_name?: string): ClassDecorator;",
        ].join("\n"),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nestjs/common/package.json"),
        JSON.stringify({ name: "@nestjs/common", types: "./index.d.ts" }),
      );
      writeFileSync(
        path.join(cwd, "node_modules/@nestjs/common/index.d.ts"),
        "export function Module(_metadata?: unknown): ClassDecorator;\n",
      );
      writeFileSync(
        path.join(cwd, "src/email.queue.ts"),
        [
          'import { BaseQueue, Queue } from "@nest-boot/queue";',
          '@Queue("email")',
          "export class EmailQueue extends BaseQueue {}",
        ].join("\n"),
      );
      writeFileSync(
        path.join(cwd, "src/invalid.module.ts"),
        [
          'import { Module } from "@nestjs/common";',
          'import { EmailQueue } from "./email.queue.js";',
          "@Module({ providers: [EmailQueue] })",
          "export class InvalidModule {}",
        ].join("\n"),
      );
      writeFileSync(
        path.join(cwd, "src/valid.module.ts"),
        [
          'import { QueueModule } from "@nest-boot/queue";',
          'import { Module } from "@nestjs/common";',
          'import { EmailQueue } from "./email.queue.js";',
          "@Module({ imports: [QueueModule], providers: [EmailQueue] })",
          "export class ValidModule {}",
        ].join("\n"),
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: [
          {
            files: ["**/*.ts"],
            languageOptions: {
              parser: tsParser,
              parserOptions: { projectService: true },
            },
            plugins: { "nest-boot": nestBoot },
            rules: { "nest-boot/queue-require-module-import": "error" },
          },
        ],
      });

      const [invalidResult, validResult] = await eslint.lintFiles([
        "src/invalid.module.ts",
        "src/valid.module.ts",
      ]);

      expect(invalidResult?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/queue-require-module-import",
          messageId: "missingQueueModuleImport",
        }),
      ]);
      expect(validResult?.messages).toEqual([]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
