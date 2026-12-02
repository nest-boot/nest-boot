import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  type DatabaseCommandFixture,
  databaseCommandFixture,
} from "../fixtures/database-command.fixture.js";

describe("database migration commands", { timeout: 30000 }, () => {
  let app: DatabaseCommandFixture;

  beforeEach(async () => {
    app = await databaseCommandFixture();
  });

  afterEach(async () => {
    process.exitCode = undefined;
    await app.close();
  });

  it("generates Migration00000000000000 without touching database tables and refuses to overwrite it", async () => {
    const directory = join(app.directory, "init-migrations");
    const output = await app.succeed(
      "database",
      "migration",
      "init",
      "--path",
      directory,
      "--dump",
    );
    expect(output).toContain("create role anonymous nologin noinherit");
    expect(output).toContain("create role authenticated nologin noinherit");
    expect(output).toContain(
      "alter default privileges in schema %I grant all on tables to anonymous, authenticated",
    );
    expect(output).toContain("Created Migration00000000000000.js\n");
    expect(await readdir(directory)).toEqual(["Migration00000000000000.js"]);
    expect(
      await readFile(join(directory, "Migration00000000000000.js"), "utf8"),
    ).toContain("class Migration00000000000000 extends Migration");
    expect(await app.hasTable("command_record")).toBe(false);
    expect(await app.hasTable("mikro_orm_migrations")).toBe(false);

    const duplicate = await app.run(
      "database",
      "migration",
      "init",
      "--path",
      directory,
    );
    expect(duplicate.code).toBe(1);
    expect(duplicate.output).toContain(
      "Migration Migration00000000000000.js already exists.",
    );
  });

  it("provisions request roles and default privileges before RLS entity migrations and rolls back cleanly", async () => {
    await app.close();
    app = await databaseCommandFixture({ includeProtectedEntity: true });

    expect(await app.succeed("database", "migration", "init")).toBe(
      "Created Migration00000000000000.js\n",
    );
    const schemaMigration = await app.generateMigration("entities");
    expect(await app.migrationNames()).toEqual([
      "Migration00000000000000",
      schemaMigration,
    ]);

    expect(await app.succeed("database", "migration", "up")).toBe(
      "Applied 2 migration(s).\n",
    );

    await app.query(
      "insert into protected_record (title) values (?)",
      ["visible"],
      "authenticated",
    );
    const authenticatedRows = await app.query<{ title: string }>(
      "select title from protected_record",
      [],
      "authenticated",
    );
    expect(authenticatedRows).toEqual([{ title: "visible" }]);

    const anonymousRows = await app.query<{ title: string }>(
      "select title from protected_record",
      [],
      "anonymous",
    );
    expect(anonymousRows).toEqual([]);

    await app.succeed("database", "migration", "down", "--to", "0");
    expect(await app.hasTable("protected_record")).toBe(false);
    expect(await app.succeed("database", "migration", "list")).toBe(
      "No executed migrations.\n",
    );
    expect(
      await app.query<{ rolname: string }>(
        "select rolname from pg_roles where rolname in ('anonymous', 'authenticated') order by rolname",
      ),
    ).toEqual([{ rolname: "anonymous" }, { rolname: "authenticated" }]);

    expect(await app.succeed("database", "migration", "up")).toBe(
      "Applied 2 migration(s).\n",
    );
    expect(await app.hasTable("protected_record")).toBe(true);
  });

  it("applies default privileges to the runtime --schema passed to migration up", async () => {
    await app.succeed("database", "migration", "init");
    await app.generateMigration("tenant_entities");
    await app.succeed("database", "migration", "up", "--schema", "tenant_a");

    expect(await app.hasTable("command_record", "tenant_a")).toBe(true);
    expect(await app.hasTable("command_record", "public")).toBe(false);
    await app.query(
      "insert into tenant_a.command_record (name) values (?)",
      ["scoped"],
      "authenticated",
    );
    expect(
      await app.query<{ name: string }>(
        "select name from tenant_a.command_record",
        [],
        "anonymous",
      ),
    ).toEqual([{ name: "scoped" }]);
  });

  it("generates a migration and SQL in the requested directory without creating entity tables", async () => {
    const directory = join(app.directory, "custom-migrations");
    const output = await app.succeed(
      "database",
      "migration",
      "create",
      "--name",
      "initial",
      "--path",
      directory,
      "--dump",
    );
    expect(output).toContain('create table "command_record"');
    const files = await readdir(directory);
    expect(files).toHaveLength(1);
    expect(await readFile(join(directory, files[0]), "utf8")).toContain(
      'create table "command_record"',
    );
    expect(await app.hasTable("command_record")).toBe(false);
  });

  it("tracks pending and executed migrations and avoids generating an empty migration", async () => {
    const migration = await app.generateMigration("initial");
    expect(await app.succeed("database", "migration", "list")).toBe(
      "No executed migrations.\n",
    );
    expect(await app.succeed("database", "migration", "pending")).toBe(
      `${migration}\n`,
    );
    await app.succeed("database", "migration", "up", "--from", "0");
    expect(await app.hasTable("command_record")).toBe(true);
    expect(await app.succeed("database", "migration", "list")).toMatch(
      new RegExp(`${migration}\\t\\d{4}-\\d{2}-\\d{2}T`),
    );
    expect(await app.succeed("database", "migration", "pending")).toBe(
      "No pending migrations.\n",
    );
    expect(await app.succeed("database", "migration", "up")).toBe(
      "Applied 0 migration(s).\n",
    );
    expect(await app.succeed("database", "migration", "create")).toBe(
      "Schema is up-to-date.\n",
    );
    expect(await app.migrationNames()).toEqual([migration]);
  });

  it("applies a named migration range and rolls back to zero", async () => {
    const first = await app.generateMigration("initial");
    app.setFeatureEnabled(true);
    const second = await app.generateMigration("optional");
    await app.succeed("database", "migration", "up", "--to", first);
    expect(await app.hasTable("command_record")).toBe(true);
    expect(await app.hasTable("added_record")).toBe(false);
    expect(await app.succeed("database", "migration", "pending")).toBe(
      `${second}\n`,
    );
    await app.succeed(
      "database",
      "migration",
      "up",
      "--from",
      first,
      "--to",
      second,
      "--schema",
      "public",
    );
    expect(await app.hasTable("added_record")).toBe(true);
    await app.succeed("database", "migration", "down", "--to", "0");
    expect(await app.hasTable("command_record")).toBe(false);
    expect(await app.hasTable("added_record")).toBe(false);
    expect(await app.succeed("database", "migration", "list")).toBe(
      "No executed migrations.\n",
    );
  });

  it("parses a comma/space selection and rolls back only the selected migration", async () => {
    const first = await app.generateMigration("initial");
    app.setFeatureEnabled(true);
    const second = await app.generateMigration("optional");
    await app.succeed(
      "database",
      "migration",
      "up",
      "--only",
      `${first},  ${second}, `,
    );
    await app.query("insert into command_record (name) values ('keep')");
    expect(await app.hasTable("added_record")).toBe(true);
    await app.succeed("database", "migration", "down", "--only", second);
    expect(await app.hasTable("added_record")).toBe(false);
    expect(await app.records()).toEqual([{ name: "keep" }]);
    expect(await app.succeed("database", "migration", "pending")).toBe(
      `${second}\n`,
    );
  });

  it.each(["--from", "--to"])(
    "rejects --only with %s before changing data or migration history",
    async (range) => {
      const migration = await app.generateMigration("initial");
      await app.succeed("database", "migration", "up");
      await app.query("insert into command_record (name) values ('keep')");
      const history = await app.succeed("database", "migration", "list");
      for (const command of ["up", "down"]) {
        const result = await app.run(
          "database",
          "migration",
          command,
          "--only",
          migration,
          range,
          "0",
        );
        expect(result.code).toBe(1);
        expect(result.output).toContain("Use --only or --from/--to");
        expect(await app.records()).toEqual([{ name: "keep" }]);
        expect(await app.succeed("database", "migration", "list")).toBe(
          history,
        );
      }
    },
  );

  it("returns a failing check for a new entity without changing existing data", async () => {
    await app.generateMigration("initial");
    await app.succeed("database", "migration", "up");
    await app.query("insert into command_record (name) values ('keep')");
    await app.succeed("database", "migration", "check");
    app.setFeatureEnabled(true);
    const result = await app.run("database", "migration", "check");
    expect(result.code).toBe(1);
    expect(result.output).toContain("Schema changes require a migration.");
    expect(await app.hasTable("added_record")).toBe(false);
    expect(await app.records()).toEqual([{ name: "keep" }]);
  });

  it.each([false, true])(
    "fresh reruns migration history and replaces existing data (seed: %s)",
    async (seed) => {
      const migration = await app.generateMigration("initial");
      await app.succeed("database", "migration", "up");
      await app.query("insert into command_record (name) values ('old')");
      await app.succeed(
        "database",
        "migration",
        "fresh",
        ...(seed ? ["--seed", "ConfiguredSeeder"] : []),
      );
      expect(await app.records()).toEqual(seed ? [{ name: "configured" }] : []);
      expect(await app.query("select name from mikro_orm_migrations")).toEqual([
        { name: migration },
      ]);
    },
  );
});
