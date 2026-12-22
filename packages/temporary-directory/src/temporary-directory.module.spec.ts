import { randomUUID } from "node:crypto";
import { readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import {
  RequestContext,
  RequestContextMiddlewareManager,
  RequestContextModule,
} from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";

import { TemporaryDirectoryService } from "./services/temporary-directory.service.js";
import { TemporaryDirectoryModule } from "./temporary-directory.module.js";

describe("TemporaryDirectoryModule", () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule],
    }).compile();
  });

  afterAll(async () => {
    await moduleRef?.close();
  });

  it("exports TemporaryDirectoryService and removes the system temp root with nested files after completion", async () => {
    const service = moduleRef.get(TemporaryDirectoryService);
    let root = "";

    await RequestContext.run(
      async () => {
        const childPath = await service.create("audio");
        root = dirname(dirname(childPath));
        expect(dirname(root)).toBe(tmpdir());
        expect(basename(root)).toMatch(/^nest-boot-.{6}$/);

        await writeFile(join(childPath, "input"), "audio");
      },
      { type: "test", moduleRef: moduleRef.get(ModuleRef) },
    );

    await expect(stat(root)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("removes the request root and nested files when the context callback throws", async () => {
    const service = moduleRef.get(TemporaryDirectoryService);
    const expected = new Error("callback failed");
    let root = "";

    await expect(
      RequestContext.run(
        async () => {
          const childPath = await service.create();
          root = dirname(childPath);
          await writeFile(join(childPath, "input"), "audio");
          throw expected;
        },
        { type: "test", moduleRef: moduleRef.get(ModuleRef) },
      ),
    ).rejects.toBe(expected);

    await expect(stat(root)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

describe("TemporaryDirectoryModule configuration", () => {
  it("registers the lifecycle middleware once with both static and configured imports", async () => {
    using registerMiddleware = vi.spyOn(
      RequestContextMiddlewareManager.prototype,
      "use",
    );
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
          expect(dirname(root)).toBe(tmpdir());
        },
        { type: "test", moduleRef: app.get(ModuleRef) },
      );
    } finally {
      await app.close();
    }
  });

  it("allocates one root directly under tmpdir only after the first valid create call", async () => {
    const prefix = `temp-lazy-test-${randomUUID()}-`;
    const roots = async () =>
      (await readdir(tmpdir())).filter((name) => name.startsWith(prefix));
    const app = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule.forRoot({ prefix })],
    }).compile();
    const service = app.get(TemporaryDirectoryService);
    const options = { type: "test", moduleRef: app.get(ModuleRef) };
    try {
      await RequestContext.run(async () => {
        await expect(service.create("../invalid")).rejects.toThrow(TypeError);
        expect(await roots()).toEqual([]);
      }, options);
      expect(await roots()).toEqual([]);

      await RequestContext.run(async () => {
        const [first, second] = await Promise.all([
          service.create(),
          RequestContext.run(() => service.create()),
        ]);
        expect(first).not.toBe(second);
        expect(dirname(first)).toBe(dirname(second));
        expect(basename(first)).toHaveLength(6);
        expect(basename(second)).toHaveLength(6);
        expect((await readdir(dirname(first))).sort()).toEqual(
          [basename(first), basename(second)].sort(),
        );
        expect(dirname(dirname(first))).toBe(tmpdir());
        expect(await roots()).toEqual([basename(dirname(first))]);
      }, options);
      expect(await roots()).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("leaves requests in an application without the module untouched", async () => {
    const optedIn = await Test.createTestingModule({
      imports: [TemporaryDirectoryModule],
    }).compile();
    let other: TestingModule | undefined;
    try {
      other = await Test.createTestingModule({
        imports: [RequestContextModule],
      }).compile();
      await RequestContext.run(
        async () => {
          await expect(
            optedIn.get(TemporaryDirectoryService).create(),
          ).rejects.toThrow("Temporary directory context is not initialized");
        },
        { type: "test", moduleRef: other.get(ModuleRef) },
      );
    } finally {
      try {
        await other?.close();
      } finally {
        await optedIn.close();
      }
    }
  });

  it.each(["sync", "async"])(
    "uses the %s root options alongside static imports",
    async (registration) => {
      const prefix = `test-${randomUUID()}-`;
      const options = { prefix };
      const root =
        registration === "sync"
          ? TemporaryDirectoryModule.forRoot(options)
          : TemporaryDirectoryModule.forRootAsync({
              useFactory: () => options,
            });
      const app = await Test.createTestingModule({
        imports: [root, TemporaryDirectoryModule],
      }).compile();
      let otherApp: TestingModule | undefined;
      try {
        otherApp = await Test.createTestingModule({
          imports: [TemporaryDirectoryModule],
        }).compile();
        const service = app.get(TemporaryDirectoryService);
        await RequestContext.run(
          async () => {
            const child = await service.create();
            const requestRoot = dirname(child);
            expect(dirname(requestRoot)).toBe(tmpdir());
            expect(basename(requestRoot).startsWith(prefix)).toBe(true);
            expect(basename(requestRoot)).toHaveLength(prefix.length + 6);
          },
          { type: "test", moduleRef: app.get(ModuleRef) },
        );
        await RequestContext.run(
          async () => {
            const child = await service.create();
            expect(dirname(dirname(child))).toBe(tmpdir());
            expect(basename(dirname(child)).startsWith(prefix)).toBe(true);
          },
          { type: "worker", moduleRef: app.get(ModuleRef) },
        );
      } finally {
        try {
          await otherApp?.close();
        } finally {
          await app.close();
        }
      }
    },
  );

  it.each([
    "",
    ".",
    "..",
    "../elsewhere",
    "drive:name",
    "nul\0byte",
    "/absolute",
    "nested/dir",
    "nested\\dir",
  ])("rejects an invalid prefix %j during configuration", async (prefix) => {
    await expect(
      Test.createTestingModule({
        imports: [TemporaryDirectoryModule.forRoot({ prefix })],
      }).compile(),
    ).rejects.toThrow(
      "prefix must be a non-empty filename prefix without path syntax",
    );
  });
});
