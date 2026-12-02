import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";

import type { IMigrationGenerator, MikroORM } from "@mikro-orm/core";

import { DatabaseMigrationInitCommand } from "./database-migration-init.command.js";

describe("DatabaseMigrationInitCommand", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "nb-db-init-unit-"));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  /**
   * Builds a command instance backed by a minimal ORM double.
   * @param options - Migration and schema configuration overrides.
   * @param options.baseDir - Base directory for resolving relative paths.
   * @param options.emit - Emitted file format.
   * @param options.path - Compiled migrations directory.
   * @param options.pathTs - TypeScript migrations directory.
   * @param options.migrationsSchema - Schema configured on migrations options.
   * @param options.configSchema - Schema configured on root ORM options.
   * @param options.defaultSchema - Default schema reported by the platform.
   * @param options.fileName - Custom migration filename formatter.
   * @param options.generator - Custom migration generator constructor.
   * @returns Command instance and captured stdout reader.
   */
  function createCommand(options: {
    baseDir?: string;
    emit?: "ts" | "js" | "cjs";
    path?: string;
    pathTs?: string;
    migrationsSchema?: string;
    configSchema?: string;
    defaultSchema?: string;
    fileName?: (timestamp: string, name?: string) => string;
    generator?: new (...args: unknown[]) => IMigrationGenerator;
  }) {
    let stdout = "";
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        stdout += String(chunk);
        callback();
      },
    });
    const migrations = {
      emit: options.emit ?? "ts",
      path: options.path,
      pathTs: options.pathTs,
      schema: options.migrationsSchema,
      fileName:
        options.fileName ??
        ((timestamp: string, name?: string) =>
          `Migration${timestamp}${name ? `_${name}` : ""}`),
      generator: options.generator,
    };
    const orm = {
      config: {
        get: (key: string) => {
          if (key === "migrations") {
            return migrations;
          }
          if (key === "baseDir") {
            return options.baseDir ?? directory;
          }
          if (key === "schema") {
            return options.configSchema;
          }
          return undefined;
        },
        getNamingStrategy: () => ({
          classToMigrationName: (timestamp: string, name?: string) =>
            `Migration${timestamp}${name ? `_${name}` : ""}`,
        }),
      },
      em: {
        getDriver: () => ({}),
        getPlatform: () => ({
          getDefaultSchemaName: () => options.defaultSchema ?? "public",
        }),
      },
    } as unknown as MikroORM;

    const command = new DatabaseMigrationInitCommand(orm);
    command.directory = undefined;
    command.dump = false;
    command.schema = undefined;
    command.context = { stdout: stream } as typeof command.context;
    return { command, getOutput: () => stdout };
  }

  it("generates Migration00000000000000.ts without a suffix name and dumps SQL when requested", async () => {
    const { command, getOutput } = createCommand({
      pathTs: "src/database/migrations",
    });
    command.dump = true;

    await command.execute();

    const filePath = join(
      directory,
      "src/database/migrations/Migration00000000000000.ts",
    );
    const content = await readFile(filePath, "utf8");
    expect(content).toContain(
      "export class Migration00000000000000 extends Migration",
    );
    expect(content).toContain("override name = 'Migration00000000000000';");
    expect(content).toContain("override down(): void | Promise<void>");
    expect(content).toContain("coalesce(current_schema(), 'public')");
    expect(content).toContain(
      "grant usage on schema %I to anonymous, authenticated",
    );
    expect(getOutput()).toContain(
      "grant anonymous, authenticated to current_user;",
    );
    expect(getOutput()).toContain("Created Migration00000000000000.ts\n");
  });

  it("quotes custom schema names and creates the schema before granting privileges", async () => {
    const { command } = createCommand({
      pathTs: "migrations",
      configSchema: "tenant'\"alpha",
    });

    await command.execute();

    const content = await readFile(
      join(directory, "migrations/Migration00000000000000.ts"),
      "utf8",
    );
    expect(content).toContain('create schema if not exists "tenant\'""alpha";');
    expect(content).toContain("else 'tenant''\"alpha' end");
    expect(content).toContain(
      "alter default privileges in schema %I grant all on tables to anonymous, authenticated",
    );

    const explicitSchema = createCommand({ pathTs: "explicit-schema" });
    explicitSchema.command.schema = "tenant_beta";
    await explicitSchema.command.execute();
    expect(
      await readFile(
        join(directory, "explicit-schema/Migration00000000000000.ts"),
        "utf8",
      ),
    ).toContain("else 'tenant_beta' end");
  });

  it("falls back to public when configured schema is wildcard and rejects explicit wildcard or empty --schema", async () => {
    const wildcardConfig = createCommand({
      pathTs: "migrations",
      configSchema: "*",
    });
    await wildcardConfig.command.execute();
    expect(
      await readFile(
        join(directory, "migrations/Migration00000000000000.ts"),
        "utf8",
      ),
    ).toContain("coalesce(current_schema(), 'public')");

    const emptySchema = createCommand({ pathTs: "other" });
    emptySchema.command.schema = "   ";
    await expect(emptySchema.command.execute()).rejects.toThrow(
      "Schema name must not be empty.",
    );

    const wildcardFlag = createCommand({ pathTs: "other" });
    wildcardFlag.command.schema = "*";
    await expect(wildcardFlag.command.execute()).rejects.toThrow(
      "Wildcard schema '*' is not supported for database migration init.",
    );
  });

  it("detects fallback migration folders when path and pathTs are omitted", async () => {
    const plainRoot = await mkdtemp(join(tmpdir(), "nb-db-init-plain-"));
    const tsSrcRoot = await mkdtemp(join(tmpdir(), "nb-db-init-tssrc-"));
    const jsDistRoot = await mkdtemp(join(tmpdir(), "nb-db-init-jsdist-"));
    const jsBuildRoot = await mkdtemp(join(tmpdir(), "nb-db-init-jsbuild-"));
    const jsSrcOnlyRoot = await mkdtemp(join(tmpdir(), "nb-db-init-jssrc-"));

    try {
      await mkdir(join(tsSrcRoot, "src"));
      await mkdir(join(jsDistRoot, "src"));
      await mkdir(join(jsDistRoot, "dist"));
      await mkdir(join(jsBuildRoot, "src"));
      await mkdir(join(jsBuildRoot, "build"));
      await mkdir(join(jsSrcOnlyRoot, "src"));

      await createCommand({ baseDir: plainRoot, emit: "ts" }).command.execute();
      expect(
        await readFile(
          join(plainRoot, "migrations/Migration00000000000000.ts"),
          "utf8",
        ),
      ).toContain("Migration00000000000000");

      await createCommand({ baseDir: tsSrcRoot, emit: "ts" }).command.execute();
      expect(
        await readFile(
          join(tsSrcRoot, "src/migrations/Migration00000000000000.ts"),
          "utf8",
        ),
      ).toContain("Migration00000000000000");

      await createCommand({
        baseDir: jsDistRoot,
        emit: "cjs",
      }).command.execute();
      expect(
        await readFile(
          join(jsDistRoot, "dist/migrations/Migration00000000000000.cjs"),
          "utf8",
        ),
      ).toContain("exports.Migration00000000000000 = Migration00000000000000;");

      await createCommand({
        baseDir: jsBuildRoot,
        emit: "js",
      }).command.execute();
      expect(
        await readFile(
          join(jsBuildRoot, "build/migrations/Migration00000000000000.js"),
          "utf8",
        ),
      ).toContain("exports.Migration00000000000000 = Migration00000000000000;");

      await createCommand({
        baseDir: jsSrcOnlyRoot,
        emit: "js",
      }).command.execute();
      expect(
        await readFile(
          join(jsSrcOnlyRoot, "src/migrations/Migration00000000000000.js"),
          "utf8",
        ),
      ).toContain("exports.Migration00000000000000 = Migration00000000000000;");
    } finally {
      await Promise.all(
        [plainRoot, tsSrcRoot, jsDistRoot, jsBuildRoot, jsSrcOnlyRoot].map(
          (dir) => rm(dir, { recursive: true, force: true }),
        ),
      );
    }
  });

  it("supports custom generator and fileName with extension while ignoring declaration files", async () => {
    const targetDir = join(directory, "custom");
    await mkdir(targetDir, { recursive: true });
    await writeFile(
      join(targetDir, "Migration00000000000000.d.ts"),
      "export {};\n",
    );

    class CustomGenerator implements IMigrationGenerator {
      generate(): Promise<[string, string]> {
        return Promise.resolve(["", ""]);
      }
      createStatement(sql: string): string {
        return sql;
      }
      generateMigrationFile(className: string): string {
        return `// custom ${className}\n`;
      }
    }

    const { command, getOutput } = createCommand({
      pathTs: "custom",
      fileName: (timestamp) => `Migration${timestamp}.ts`,
      generator: CustomGenerator,
    });

    await command.execute();
    expect(getOutput()).toBe("Created Migration00000000000000.ts\n");
    expect(
      await readFile(join(targetDir, "Migration00000000000000.ts"), "utf8"),
    ).toBe("// custom Migration00000000000000\n");

    await expect(command.execute()).rejects.toThrow(
      "Migration Migration00000000000000.ts already exists.",
    );

    const mismatched = createCommand({
      pathTs: "mismatched",
      emit: "ts",
      fileName: (timestamp) => `Migration${timestamp}.cjs`,
    });
    await expect(mismatched.command.execute()).rejects.toThrow(
      "Configured migrations.fileName extension '.cjs' does not match emit format 'ts'.",
    );
  });
});
