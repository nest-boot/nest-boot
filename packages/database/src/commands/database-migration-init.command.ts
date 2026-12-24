import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import {
  JSMigrationGenerator,
  TSMigrationGenerator,
} from "@mikro-orm/migrations";
import type { AbstractSqlDriver } from "@mikro-orm/sql";
import { Command, Option } from "@nest-boot/command";

import { resolveMigrationDirectory } from "../utils/resolve-migration-directory.util.js";
import { writeMigrationIndex } from "../utils/write-migration-index.util.js";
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
      // PostgreSQL checks CREATEROLE before detecting duplicate roles. Check
      // SET separately because an existing member may lack ADMIN OPTION.
      ...["anonymous", "authenticated"].flatMap((role) => [
        `do $$ begin if not exists (select from pg_roles where rolname = '${role}') then create role ${role} nologin noinherit; end if; exception when duplicate_object then null; end $$;`,
        `do $$ begin if current_setting('is_superuser') = 'on' or not pg_has_role(current_user, '${role}', case when current_setting('server_version_num')::int >= 160000 then 'SET' else 'MEMBER' end) then grant ${role} to current_user; end if; end $$;`,
      ]),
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

    const targetDirectory = resolveMigrationDirectory(
      this.orm.config,
      this.directory,
    );

    // A migration keeps its name across emit formats.
    for (const extension of ["ts", "js", "mts", "mjs", "cts", "cjs"]) {
      const sibling = `${baseName}.${extension}`;
      if (extension !== emit && existsSync(join(targetDirectory, sibling))) {
        throw new Error(`Migration ${sibling} already exists.`);
      }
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

    await mkdir(targetDirectory, { recursive: true });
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

    if (emit === "ts") {
      await writeMigrationIndex(targetDirectory, fileName);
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
}
