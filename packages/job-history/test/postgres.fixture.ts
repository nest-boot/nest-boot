import { randomUUID } from "node:crypto";

import { PgliteDriver } from "@mikro-orm/pglite";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { MikroORM } from "@mikro-orm/sql";
import { ConfigService } from "@nest-boot/config";
import type { DatabaseModuleOptions } from "@nest-boot/database";
import { Pool, type PoolClient } from "pg";

import { Job as JobEntity } from "../src/entities/job.entity.js";

interface NativePgliteClient {
  waitReady?: Promise<unknown>;
  closed?: boolean;
  query: PoolClient["query"];
  close: () => Promise<void>;
}

export type SqlQueryClient = Pick<PoolClient, "query" | "release">;

export interface SqlQueryPool {
  query: Pool["query"];
  connect: () => Promise<SqlQueryClient>;
}

/**
 * Creates an isolated database for Job history tests, defaulting to in-memory PGlite when
 * `QUEUE_TEST_DATABASE_URL` and `DATABASE_URL` are unset.
 * @param schemaName - Optional schema name within the isolated database.
 * @returns Connection options, SQL query helper, and cleanup for this test suite.
 */
export async function createPostgresFixture(schemaName?: string) {
  const baseConnectionString =
    ConfigService.get("QUEUE_TEST_DATABASE_URL") ??
    ConfigService.get("DATABASE_URL") ??
    "memory://";
  const database = `queue_test_${randomUUID().replaceAll("-", "")}`;
  const schema = schemaName ?? database;
  const protocol = new URL(baseConnectionString).protocol;

  if (protocol === "memory:" || protocol === "file:") {
    const bootstrapOrm = await MikroORM.init({
      driver: PgliteDriver,
      dbName: "memory://",
      driverOptions: { destroy: false },
      entities: [JobEntity],
    });
    const connection = bootstrapOrm.em.getConnection() as unknown as {
      getNativeClient: () => Promise<NativePgliteClient>;
    };
    const pglite = await connection.getNativeClient();
    await pglite.waitReady;

    await pglite.query(`do $$ begin
      create role authenticated nologin noinherit;
    exception when duplicate_object or unique_violation then null;
    end $$`);
    await pglite.query("grant authenticated to current_user");
    if (schema !== "public") {
      await pglite.query(`create schema if not exists "${schema}"`);
    }

    const query: Pool["query"] = ((queryText: string, values?: unknown[]) =>
      pglite.query(queryText, values)) as Pool["query"];

    const pool: SqlQueryPool = {
      query,
      connect: () =>
        Promise.resolve({
          query,
          release: () => undefined,
        }),
    };

    const databaseOptions: Pick<
      DatabaseModuleOptions,
      "clientUrl" | "dbName" | "driver" | "driverOptions" | "schema"
    > = {
      driver: PgliteDriver,
      dbName: "memory://",
      driverOptions: { pglite, destroy: false },
      schema,
    };

    return {
      isPglite: true,
      connection: { connectionString: "memory://", schema },
      databaseOptions,
      pool,
      async close() {
        await bootstrapOrm.close();
        if (!pglite.closed) {
          await pglite.close();
        }
      },
    };
  }

  const admin = new Pool({ connectionString: baseConnectionString });
  // Shared request role used by application session-context integration tests.
  await admin.query(`do $$ begin
    create role authenticated nologin noinherit;
  exception when duplicate_object or unique_violation then null;
  end $$`);
  await admin.query(`create database "${database}"`);
  const url = new URL(baseConnectionString);
  url.pathname = database;
  const connectionString = url.toString();
  const pgPool = new Pool({ connectionString });

  const databaseOptions: Pick<
    DatabaseModuleOptions,
    "clientUrl" | "dbName" | "driver" | "driverOptions" | "schema"
  > = {
    driver: PostgreSqlDriver,
    clientUrl: connectionString,
    schema,
  };

  return {
    isPglite: false,
    connection: { connectionString, schema },
    databaseOptions,
    pool: pgPool as SqlQueryPool,
    async close() {
      await pgPool.end();
      await admin.query(`drop database "${database}"`);
      await admin.end();
    },
  };
}
