import { randomUUID } from "node:crypto";
import {
  mkdtempDisposable,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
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
        childPath = await service.create("audio");
        root = dirname(dirname(childPath));
        expect(dirname(root)).toBe(join(tmpdir(), "nest-boot"));
        expect(basename(root)).toHaveLength(6);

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
          childPath = await service.create();
          root = dirname(childPath);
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

describe("TemporaryDirectoryModule configuration", () => {
  it("registers the lifecycle middleware once with both static and configured imports", async () => {
    using registerMiddleware = vi.spyOn(RequestContext, "registerMiddleware");
    const app = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule, TemporaryDirectoryModule.forRoot()],
    }).compile();
    try {
      const registrations = registerMiddleware.mock.calls.filter(
        ([name]) => name === "temporary-directory",
      );
      expect(registrations).toHaveLength(1);
      await RequestContext.run(
        async () => {
          const root = dirname(
            await app.get(TemporaryDirectoryService).create(),
          );
          expect(dirname(root)).toBe(join(tmpdir(), "nest-boot"));
        },
        { type: "test", moduleRef: app.get(ModuleRef) },
      );
    } finally {
      await app.close();
    }
  });

  it("leaves the base directory absent until the first valid create call", async () => {
    const baseDir = `temp-lazy-test-${randomUUID()}`;
    const basePath = join(tmpdir(), baseDir);
    const app = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule.forRoot({ baseDir })],
    }).compile();
    const service = app.get(TemporaryDirectoryService);
    const options = { type: "test", moduleRef: app.get(ModuleRef) };
    try {
      await RequestContext.run(async () => {
        await expect(service.create("../invalid")).rejects.toThrow(TypeError);
        await expect(stat(basePath)).rejects.toMatchObject({ code: "ENOENT" });
      }, options);
      await expect(stat(basePath)).rejects.toMatchObject({ code: "ENOENT" });

      await RequestContext.run(async () => {
        const [first, second] = await Promise.all([
          service.create(),
          RequestContext.run(() => service.create()),
        ]);
        expect(first).not.toBe(second);
        expect(dirname(first)).toBe(dirname(second));
        expect(await readdir(basePath)).toEqual([basename(dirname(first))]);
      }, options);
      expect(await readdir(basePath)).toEqual([]);
    } finally {
      await app.close();
      await rm(basePath, { recursive: true, force: true });
    }
  });

  it("leaves requests in an application without the module untouched", async () => {
    const optedIn = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule],
    }).compile();
    const other = await Test.createTestingModule({
      imports: [RequestContextModule],
    }).compile();
    try {
      await RequestContext.run(
        (context) => {
          expect(context.get(TEMPORARY_DIRECTORY_ROOT)).toBeUndefined();
        },
        { type: "test", moduleRef: other.get(ModuleRef) },
      );
    } finally {
      await other.close();
      await optedIn.close();
    }
  });

  it.each(["sync", "async"])(
    "uses the %s root options alongside static imports",
    async (registration) => {
      await using base = await mkdtempDisposable(
        join(tmpdir(), "temp-base-test-"),
      );
      const options = { baseDir: basename(base.path) };
      const root =
        registration === "sync"
          ? TemporaryDirectoryModule.forRoot(options)
          : TemporaryDirectoryModule.forRootAsync({
              useFactory: () => options,
            });
      const app = await Test.createTestingModule({
        imports: [root, TemporaryDirectoryModule],
      }).compile();
      const otherApp = await Test.createTestingModule({
        imports: [TemporaryDirectoryModule],
      }).compile();
      try {
        const service = app.get(TemporaryDirectoryService);
        await RequestContext.run(
          async () => {
            const child = await service.create();
            const requestRoot = dirname(child);
            expect(dirname(requestRoot)).toBe(base.path);
            expect(basename(requestRoot)).toHaveLength(6);
            expect(await readdir(base.path)).toEqual([basename(requestRoot)]);
          },
          { type: "test", moduleRef: app.get(ModuleRef) },
        );
        await RequestContext.run(
          async () => {
            const child = await service.create();
            expect(dirname(dirname(child))).toBe(base.path);
          },
          { type: "worker" },
        );
        expect(await readdir(base.path)).toEqual([]);
      } finally {
        await otherApp.close();
        await app.close();
      }
    },
  );

  it.each([
    "",
    ".",
    "..",
    "../elsewhere",
    "/absolute",
    "nested/dir",
    "nested\\dir",
  ])("rejects an invalid baseDir %j during configuration", async (baseDir) => {
    await expect(
      Test.createTestingModule({
        imports: [TemporaryDirectoryModule.forRoot({ baseDir })],
      }).compile(),
    ).rejects.toThrow("baseDir must be a single directory name");
  });
});
