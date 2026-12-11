import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import plugin from "@nest-boot/eslint";
import app from "@nest-boot/eslint/app";
import base from "@nest-boot/eslint/base";
import library from "@nest-boot/eslint/library";
import { ESLint } from "eslint";

describe("entry persistence in application and library presets", () => {
  let cwd: string;

  beforeEach(async () => {
    cwd = await mkdtemp(join(process.cwd(), ".eslint-entry-"));
  });
  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true });
  });

  it.each([
    { name: "app", preset: app, dir: "src/app/tasks" },
    { name: "library", preset: library, dir: "src/tasks" },
  ])("keeps database access out of $name entries", async ({ preset, dir }) => {
    const sources: Record<string, string> = {
      "package.json": '{"type":"module"}',
      "tsconfig.json": JSON.stringify({
        compilerOptions: { module: "NodeNext" },
        include: ["src"],
      }),
      "node_modules/@nest-boot/database/package.json":
        '{"name":"@nest-boot/database","type":"module","types":"./index.d.ts"}',
      "node_modules/@nest-boot/database/index.d.ts":
        "export declare class BaseEntity {} export declare class EntityRepository<T> { findAll(): T[]; }",
      "node_modules/catalog/package.json":
        '{"name":"catalog","type":"module","types":"./index.d.ts"}',
      "node_modules/catalog/index.d.ts":
        'export { Store as Catalog, NativeStore } from "./store.js"; export * as storage from "./store.js"; export interface Task { id: string } export declare class CatalogService {}',
      "node_modules/catalog/store.d.ts":
        'import { EntityRepository, BaseEntity } from "@nest-boot/database"; import { EntityRepository as Native } from "@mikro-orm/core"; export declare class Store extends EntityRepository<BaseEntity> {} export declare class NativeStore extends Native<BaseEntity> {} export interface Model { id: string }',
      [dir + "/orm.ts"]:
        'export { EntityManager as StoreManager } from "@mikro-orm/core";',
      [dir + "/dtos/task.inputs.ts"]: "export {};",
      [dir + "/subscribers/task.subscriber.ts"]:
        "export class TaskSubscriber {}",
      [dir + "/repositories/task.repository.ts"]:
        "export class TaskRepository {}",
    };
    for (const role of ["controller", "resolver"]) {
      sources[`${dir}/${role}s/task.${role}.ts`] = [
        'import { EntityManager as EM } from "@mikro-orm/core";',
        'import { TaskRepository } from "../repositories/task.repository.js";',
        'import { Catalog as ExternalRepo } from "catalog";',
        'import { CatalogService } from "catalog";',
        'import type { Ref } from "@mikro-orm/core";',
        'void import("@nest-boot/database");',
        'import { StoreManager } from "../orm.js";',
        'import { TaskSubscriber } from "../subscribers/task.subscriber.js";',
        'import { NativeStore } from "catalog";',
        'import { storage } from "catalog";',
        'import type * as Models from "catalog";',
        'export type TaskId = Models.Task["id"];',
        'import type * as Database from "catalog";',
        "export type Store = Database.storage.Store;",
        "export const repo = storage.Store;",
      ].join("\n");
    }
    await Promise.all(
      Object.entries(sources).map(async ([file, code]) => {
        const path = join(cwd, file);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, code);
      }),
    );
    const eslint = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: preset,
    });
    const results = await eslint.lintFiles([
      `${dir}/{controllers,resolvers}/*.ts`,
    ]);
    const [input] = await eslint.lintFiles([dir + "/dtos/task.inputs.ts"]);
    expect(
      input.messages.some(
        (message) => message.ruleId === "check-file/filename-blocklist",
      ),
    ).toBe(true);
    expect(results).toHaveLength(2);
    for (const result of results) {
      const messages = result.messages.filter(
        (m) =>
          m.fatal === true ||
          [
            "no-restricted-imports",
            "no-restricted-syntax",
            "app-structure/dependencies",
            "app-structure/reexported-dependencies",
            "library-structure/layer-dependencies",
          ].includes(m.ruleId ?? ""),
      );
      expect(messages.map((m) => m.line)).toEqual([
        1, 2, 3, 6, 7, 8, 9, 10, 13,
      ]);
    }
  });

  it("keeps the shared config private and leaves standalone presets unchanged", async () => {
    expect(() => import.meta.resolve("@nest-boot/eslint/common")).toThrow();
    expect(Object.keys(plugin.configs)).toEqual(["recommended"]);
    for (const config of [base, plugin.configs.recommended]) {
      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: config,
      });
      const effective = await eslint.calculateConfigForFile(
        "src/tasks/resolvers/task.resolver.ts",
      );
      expect(effective?.rules?.["no-restricted-imports"]).toBeUndefined();
      expect(
        effective?.rules?.["library-structure/layer-dependencies"],
      ).toBeUndefined();
    }
  });
});
