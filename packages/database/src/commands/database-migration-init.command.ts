import { existsSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  JSMigrationGenerator,
  TSMigrationGenerator,
} from "@mikro-orm/migrations";
import type { AbstractSqlDriver } from "@mikro-orm/sql";
import { Command, Option } from "@nest-boot/command";

import { DatabaseCommand } from "./database.command.js";

/** Creates the initial migration for shared database roles and privileges. */
@Command({
  paths: [["database", "migration", "init"]],
  usage: {
    description:
      "Generate the initial migration for shared database roles and privileges.",
  },
})
export class DatabaseMigrationInitCommand extends DatabaseCommand {
  directory = Option.String("-p,--path");
  dump = Option.Boolean("-d,--dump", false);
  schema = Option.String("--schema");

  async execute(): Promise<void> {
    const schemaName = this.resolveSchemaName();
    const schemaSql =
      schemaName === "public"
        ? "public"
        : `"${schemaName.replaceAll('"', '""')}"`;
    const defaultSchemaLiteral = `'${schemaName.replaceAll("'", "''")}'`;
    const schemaSelection =
      schemaName === "public"
        ? "coalesce(current_schema(), 'public')"
        : `case when current_schema() is not null and current_schema() <> 'public' then current_schema() else ${defaultSchemaLiteral} end`;
    // Default ALL privileges match Nest Boot's shared-schema RLS model (covering non-RLS
    // infrastructure tables, sequences, and SQL/trigger functions); request roles are never
    // exposed to arbitrary SQL, and cluster-shared role settings are preserved if pre-created.
    const up = [
      ...(schemaName === "public"
        ? []
        : [`create schema if not exists ${schemaSql};`]),
      "do $$ begin create role anonymous nologin noinherit; exception when duplicate_object then null; end $$;",
      "do $$ begin create role authenticated nologin noinherit; exception when duplicate_object then null; end $$;",
      "grant anonymous, authenticated to current_user;",
      `do $$ declare target_schema text := ${schemaSelection}; begin execute format('grant usage on schema %I to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on tables to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on functions to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on sequences to anonymous, authenticated', target_schema); end $$;`,
    ];

    const timestamp = "00000000000000";
    const migrations = this.orm.config.get("migrations");
    const namingStrategy = this.orm.config.getNamingStrategy();
    const className = namingStrategy.classToMigrationName(timestamp);
    const emit = migrations.emit ?? "ts";
    const rawFileName = migrations.fileName
      ? migrations.fileName(timestamp)
      : className;
    const extensionMatch = /\.([mc]?[jt]s)$/i.exec(rawFileName);
    if (extensionMatch && extensionMatch[1].toLowerCase() !== emit) {
      throw new Error(
        `Configured migrations.fileName extension '.${extensionMatch[1]}' does not match emit format '${emit}'.`,
      );
    }
    const baseName = extensionMatch
      ? rawFileName.slice(0, -extensionMatch[0].length)
      : rawFileName;
    const fileName = `${baseName}.${emit}`;

    const baseDir = this.orm.config.get("baseDir");
    const defaultPath =
      (emit === "ts" && migrations.pathTs
        ? migrations.pathTs
        : migrations.path) ?? this.resolveFallbackPath(baseDir, emit);
    const targetDirectory = resolve(baseDir, this.directory ?? defaultPath);

    await mkdir(targetDirectory, { recursive: true });

    const existing = (await readdir(targetDirectory)).find(
      (entry) =>
        !entry.endsWith(".d.ts") &&
        /^[mc]?[jt]s$/.test(entry.slice(baseName.length + 1)) &&
        entry.startsWith(`${baseName}.`),
    );
    if (existing) {
      throw new Error(`Migration ${existing} already exists.`);
    }

    const driver = this.orm.em.getDriver() as unknown as AbstractSqlDriver;
    const Generator =
      migrations.generator ??
      (emit === "js" || emit === "cjs"
        ? JSMigrationGenerator
        : TSMigrationGenerator);
    const generator = new Generator(driver, namingStrategy, migrations);
    const code = await generator.generateMigrationFile(className, {
      up,
      down: [""],
    });

    try {
      await writeFile(join(targetDirectory, fileName), code, { flag: "wx" });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") {
        throw new Error(`Migration ${fileName} already exists.`, {
          cause: error,
        });
      }
      throw error;
    }

    if (this.dump) {
      this.context.stdout.write(`${up.join("\n")}\n`);
    }
    this.context.stdout.write(`Created ${fileName}\n`);
  }

  private resolveSchemaName(): string {
    if (this.schema !== undefined) {
      if (!this.schema.trim()) {
        throw new Error("Schema name must not be empty.");
      }
      if (this.schema === "*") {
        throw new Error(
          "Wildcard schema '*' is not supported for database migration init.",
        );
      }
      return this.schema;
    }

    const configured =
      this.orm.config.get("migrations").schema ??
      this.orm.config.get("schema") ??
      this.orm.em.getPlatform().getDefaultSchemaName();

    return !configured || configured === "*" ? "public" : configured;
  }

  private resolveFallbackPath(baseDir: string, emit: string): string {
    if (
      !existsSync(resolve(baseDir, "src")) ||
      existsSync(resolve(baseDir, "migrations"))
    ) {
      return "./migrations";
    }
    if (emit === "ts") {
      return "./src/migrations";
    }
    if (existsSync(resolve(baseDir, "dist"))) {
      return "./dist/migrations";
    }
    if (existsSync(resolve(baseDir, "build"))) {
      return "./build/migrations";
    }
    return "./src/migrations";
  }
}
