import { stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import { RequestContext } from "@nest-boot/request-context";
import { Test, type TestingModule } from "@nestjs/testing";

import { TemporaryDirectoryService } from "./services/temporary-directory.service.js";
import { TEMPORARY_DIRECTORY_ROOT } from "./temporary-directory.constants.js";
import { TemporaryDirectoryModule } from "./temporary-directory.module.js";

describe("TemporaryDirectoryModule", () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule],
    }).compile();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("exports TemporaryDirectoryService and removes the system temp root with nested files after completion", async () => {
    const service = moduleRef.get(TemporaryDirectoryService);
    let root = "";
    let childPath = "";

    await RequestContext.run(
      async () => {
        root = RequestContext.getOrThrow<string>(TEMPORARY_DIRECTORY_ROOT);
        expect(dirname(root)).toBe(tmpdir());
        expect(basename(root)).toMatch(/^nest-boot-.{6}$/);

        childPath = await service.create("audio");
        await writeFile(join(childPath, "input"), "audio");
        await expect(stat(childPath)).resolves.toBeDefined();
      },
      { type: "test" },
    );

    await expect(stat(childPath)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(stat(root)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("removes the request root and nested files when the context callback throws", async () => {
    const service = moduleRef.get(TemporaryDirectoryService);
    const expected = new Error("callback failed");
    let root = "";
    let childPath = "";

    await expect(
      RequestContext.run(
        async () => {
          root = RequestContext.getOrThrow<string>(TEMPORARY_DIRECTORY_ROOT);
          childPath = await service.create();
          await writeFile(join(childPath, "input"), "audio");
          throw expected;
        },
        { type: "test" },
      ),
    ).rejects.toBe(expected);

    await expect(stat(childPath)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(stat(root)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
