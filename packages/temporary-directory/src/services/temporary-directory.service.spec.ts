import { mkdir, mkdtempDisposable, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

import {
  RequestContext,
  RequestContextMiddlewareManager,
} from "@nest-boot/request-context";
import type { ModuleRef } from "@nestjs/core";

import { TemporaryDirectoryCoreModule } from "../temporary-directory-core.module.js";
import { TemporaryDirectoryService } from "./temporary-directory.service.js";

describe("TemporaryDirectoryService", () => {
  const service = new TemporaryDirectoryService();

  const manager = new RequestContextMiddlewareManager();
  const moduleRef = {
    get: (token: unknown) =>
      token === RequestContextMiddlewareManager ? manager : undefined,
  } as unknown as ModuleRef;
  new TemporaryDirectoryCoreModule(manager);

  it("rejects creation outside an active request context", async () => {
    await expect(service.create()).rejects.toThrow(
      "Temporary directory requires an active RequestContext",
    );
  });

  it("creates random children inside a shared namespace including a 64-character boundary", async () => {
    const maxNamespace = `A${"a".repeat(61)}_2`;

    await RequestContext.run(
      async () => {
        const [first, second, boundary] = await Promise.all([
          service.create("image-cache_2"),
          service.create("image-cache_2"),
          service.create(maxNamespace),
        ]);

        expect(first).not.toBe(second);
        expect(dirname(first)).toBe(dirname(second));
        expect(basename(dirname(first))).toBe("image-cache_2");
        expect(basename(first)).toHaveLength(6);
        expect(basename(second)).toHaveLength(6);
        expect(basename(dirname(boundary))).toBe(maxNamespace);
        expect(basename(boundary)).toHaveLength(6);
        await expect(stat(first)).resolves.toBeDefined();
        await expect(stat(second)).resolves.toBeDefined();
      },
      { type: "test", moduleRef },
    );
  });

  it.each([
    "",
    "a".repeat(65),
    ".",
    "..",
    "../image",
    "foo/bar",
    "foo\\bar",
    "image.v2",
    "图片",
    "image cache",
  ])("rejects the invalid namespace %j", async (namespace) => {
    await RequestContext.run(
      async () => {
        await expect(service.create(namespace)).rejects.toEqual(
          new TypeError(
            "Temporary directory namespace must be 1-64 characters using only letters, numbers, hyphens, and underscores",
          ),
        );
      },
      { type: "test", moduleRef },
    );
  });

  it("retries root allocation in the same request when the temp directory becomes available", async () => {
    await using sandbox = await mkdtempDisposable(
      join(tmpdir(), "retry-test-"),
    );
    const tempPath = join(sandbox.path, "tmp");
    vi.stubEnv(process.platform === "win32" ? "TEMP" : "TMPDIR", tempPath);
    try {
      const child = await RequestContext.run(
        async () => {
          await expect(service.create()).rejects.toMatchObject({
            code: "ENOENT",
          });
          await mkdir(tempPath);
          return await service.create();
        },
        { type: "test", moduleRef },
      );

      expect(dirname(dirname(child))).toBe(tempPath);
      await expect(stat(dirname(child))).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("finishes in-flight allocations and rejects allocations after the context ends", async () => {
    let resume!: () => void;
    const resumed = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const { pending, late } = await RequestContext.run(
      () => ({
        pending: service.create("pending"),
        late: resumed.then(() => service.create("late")),
      }),
      { type: "test", moduleRef },
    );

    await expect(stat(await pending)).rejects.toMatchObject({ code: "ENOENT" });
    resume();
    await expect(late).rejects.toThrow(
      "Temporary directory context has finished",
    );
  });

  it("isolates concurrent request contexts", async () => {
    const paths = await Promise.all(
      ["first", "second"].map(
        async () =>
          await RequestContext.run(async () => await service.create(), {
            type: "test",
            moduleRef,
          }),
      ),
    );

    expect(dirname(paths[0])).not.toBe(dirname(paths[1]));
  });
});
