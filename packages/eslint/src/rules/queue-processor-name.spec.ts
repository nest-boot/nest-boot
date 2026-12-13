import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";
import { TSESLint } from "@typescript-eslint/utils";

import rule from "./queue-processor-name.js";

const syntaxRuleTester = new RuleTester();

syntaxRuleTester.run("queue-processor-name", rule, {
  valid: [
    "@Processor(EmailJob) class EmailProcessor {}",
    "@Processor(ImportJob) class ImportProcessor {}",
    "class UnrelatedProcessor {}",
    'import { Processor } from "other-library"; @Processor(EmailJob) class OtherProcessor {}',
    "function Processor() {} @Processor(EmailJob) class OtherProcessor {}",
    'import { Processor } from "@nest-boot/queue"; function make(Processor: any) { @Processor(EmailJob) class OtherProcessor {} }',
    'import { Processor as Consume } from "@nest-boot/queue"; @Consume(EmailJob) class EmailProcessor {}',
    'import * as boot from "@nest-boot/queue"; @boot.Processor(EmailJob) class EmailProcessor {}',
    'import { EmailJob as SelectedJob } from "./email.job.js"; @Processor(SelectedJob) class EmailProcessor {}',
    'import * as queues from "./queues.js"; @Processor(queues.EmailJob) class EmailProcessor {}',
    'import * as queues from "./queues.js"; @Processor(queues["EmailJob"]) class EmailProcessor {}',
    'import * as queues from "./queues.js"; @Processor(queues[1]) class NumericKeyProcessor {}',
    "@Processor(makeJob()) class DynamicProcessor {}",
    "@Processor() class IncompleteProcessor {}",
    "const Selected = makeJob(); @Processor(Selected) class DynamicProcessor {}",
    "@OtherDecorator(EmailJob) class OtherProcessor {}",
    "@Processor(Reports) class ReportsProcessor {}",
  ],
  invalid: [
    {
      code: "@Processor(EmailJob) class SmsProcessor {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: "@Processor(EmailJob) class EmailWorker {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: "@Processor(ImportJob) class SyncProcessor {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "ImportJob", expectedName: "ImportProcessor" },
        },
      ],
    },
    {
      code: "@Processor(Reports) class ReportsWorker {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "Reports", expectedName: "ReportsProcessor" },
        },
      ],
    },
    {
      code: 'import { Processor as Consume } from "@nest-boot/queue"; @Consume(EmailJob) class OtherProcessor {}',
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: 'import * as boot from "@nest-boot/queue"; @boot.Processor(EmailJob) class OtherProcessor {}',
      errors: [{ messageId: "processorName" }],
    },
    {
      code: 'import { EmailJob as SelectedJob } from "./email.job.js"; @Processor(SelectedJob) class SelectedProcessor {}',
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: 'import * as queues from "./queues.js"; @Processor(queues.EmailJob) class OtherProcessor {}',
      errors: [{ messageId: "processorName" }],
    },
    {
      code: 'import * as boot from "@nest-boot/queue"; const { Processor: Consume } = boot; @Consume(EmailJob) class OtherProcessor {}',
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: 'import { Processor } from "@nest-boot/queue"; function scope() { type Processor = string; @Processor(EmailJob) class OtherProcessor {} }',
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: "@Processor(EmailJob) export default class {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
  ],
});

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

typedRuleTester.run("queue-processor-name", rule, {
  valid: [
    "class EmailJob {} const Selected = EmailJob; @Processor(Selected) class EmailProcessor {}",
    "class EmailJob {} const queues = { selected: EmailJob }; @Processor(queues.selected) class EmailProcessor {}",
    'import EmailJob from "./email.job.js"; class LocalJob {} @Processor(LocalJob) class LocalProcessor {} void EmailJob;',
  ],
  invalid: [
    {
      code: "class EmailJob {} const Selected = EmailJob; @Processor(Selected) class SelectedProcessor {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
    {
      code: "class EmailJob {} const queues = { selected: EmailJob }; @Processor(queues.selected) class OtherProcessor {}",
      errors: [
        {
          messageId: "processorName",
          data: { jobName: "EmailJob", expectedName: "EmailProcessor" },
        },
      ],
    },
  ],
});

describe("queue-processor-name with non-TypeScript parser", () => {
  it("does not throw when parserServices lacks TypeScript node maps", () => {
    const linter = new TSESLint.Linter();
    const messages = linter.verify("export class PlainJs {}", [
      {
        plugins: {
          "nest-boot": {
            rules: { "queue-processor-name": rule },
          },
        },
        rules: { "nest-boot/queue-processor-name": "error" },
      },
    ]);
    expect(messages).toEqual([]);
  });
});
