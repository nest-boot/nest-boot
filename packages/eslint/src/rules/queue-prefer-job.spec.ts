import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./queue-prefer-job.js";

const tester = new RuleTester({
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

const setup = `
  import { Queue as RedisQueue } from "bullmq";
  class ReportQueue extends RedisQueue {}
  declare const reports: ReportQueue;
  declare const job: { queue: ReportQueue, add(data: object): void };
`;

tester.run("queue-prefer-job", rule, {
  valid: [
    setup + 'job.add({}); reports.getJob("id"); job.queue.getDelayed();',
    "class Queue { add() {} } new Queue().add(); new Set<number>().add(1);",
    setup +
      "class CustomQueue extends ReportQueue { static add() {} } CustomQueue.add();",
    setup +
      'import { expect } from "vitest"; expect(reports.add).not.toHaveBeenCalled();',
    setup +
      'const { add: enqueue } = reports; enqueue.call(reports, "report", {});',
  ],
  invalid: [
    {
      code:
        setup +
        'class CustomQueue<T> extends RedisQueue<T> {} declare const custom: CustomQueue<string>; custom.add("hello", "world");',
      errors: [{ messageId: "preferJob", data: { method: "add" } }],
    },
    {
      code:
        setup +
        'reports.add("report", {}); const bulk = "addBulk"; job.queue[bulk]([]);',
      errors: [
        { messageId: "preferJob", data: { method: "add" } },
        { messageId: "preferJob", data: { method: "addBulk" } },
      ],
    },
    {
      code:
        setup +
        'function submit<T extends RedisQueue>(q?: T) { q?.upsertJobScheduler("daily", { every: 1000 }); }',
      errors: [
        { messageId: "preferJob", data: { method: "upsertJobScheduler" } },
      ],
    },
    {
      code:
        setup +
        'function submit(queue: Pick<RedisQueue, "add">) { return queue.add("report", {}); }',
      errors: [{ messageId: "preferJob", data: { method: "add" } }],
    },
  ],
});
