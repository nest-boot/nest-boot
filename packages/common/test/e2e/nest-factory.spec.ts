import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);

describe("NestFactory process lifetime", () => {
  it.each([
    ["standalone context", "createApplicationContext"],
    ["HTTP application", "create"],
  ])(
    "rejects concurrent and subsequent bootstraps after a %s",
    async (_label, method) => {
      await execute(process.execPath, [
        "--input-type=module",
        "-e",
        `
      import assert from "node:assert/strict";
      import { NestFactory } from "@nest-boot/common";
      const options = { logger: false, abortOnError: false };
      const first = NestFactory.${method}({providers: []}, options);
      await assert.rejects(NestFactory.createMicroservice({}), /already attempted/);
      const app = await first;
      await app.close();
      await assert.rejects(NestFactory.createApplicationContext({}), /already attempted/);
    `,
      ]);
    },
  );
  it("keeps the reservation when Nest fails during startup", async () => {
    await execute(process.execPath, [
      "--input-type=module",
      "-e",
      `
      import assert from "node:assert/strict";
      import { NestFactory } from "@nest-boot/common";
      await assert.rejects(NestFactory.createApplicationContext({providers: [{
        provide: "failure", useFactory() { throw Error("fixture failure") }
      }]}, {logger: false, abortOnError: false}), /fixture failure/);
      await assert.rejects(NestFactory.create({}), /already attempted/);
    `,
    ]);
  });
  it("rejects worker-thread bootstrap before it can create a separate container", async () => {
    await execute(process.execPath, [
      "--input-type=module",
      "-e",
      `
      import assert from "node:assert/strict";
      import { Worker } from "node:worker_threads";
      import { once } from "node:events";
      const url = import.meta.resolve("@nest-boot/common");
      const code = 'import { NestFactory } from ' + JSON.stringify(url) +
        '; await NestFactory.createApplicationContext({});';
      const worker = new Worker(new URL("data:text/javascript," + encodeURIComponent(code)));
      const [err] = await once(worker, "error");
      assert.match(err.message, /main thread/);
    `,
    ]);
  });
});
