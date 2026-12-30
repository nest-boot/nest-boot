import { randomUUID } from "node:crypto";

import { MikroORM } from "@mikro-orm/sql";
import { ConfigService } from "@nest-boot/config";
import {
  type ResolvedRedisConnection,
  resolveRedisUrl,
} from "@nest-boot/redis/connection-options";
import { Redis } from "ioredis";

import { Job as JobEntity } from "../src/entities/job.entity.js";
import { createPostgresFixture } from "./postgres.fixture.js";

/**
 * Creates a unique Redis prefix and isolated database fixture, leaving other applications untouched.
 * @param initializeSchema - Create the default schema before the application starts.
 * @returns Connection, prefix, database options, and isolated cleanup.
 */
export async function createRedisFixture(initializeSchema = true) {
  const prefix = `queue-test-${randomUUID()}`;
  const connection: ResolvedRedisConnection = await resolveRedisUrl(
    ConfigService.get("REDIS_URL", "memory://"),
  );
  const options = { connection, prefix };
  const database = await createPostgresFixture();
  const databaseOptions = {
    ...database.databaseOptions,
    entities: [JobEntity],
  };
  if (initializeSchema) {
    const orm = await MikroORM.init(databaseOptions);
    try {
      await orm.schema.create();
    } finally {
      await orm.close();
    }
  }
  return {
    options,
    database,
    databaseOptions,
    async close() {
      const client = new Redis(connection);
      try {
        let cursor = "0";
        do {
          const result = await client.scan(
            cursor,
            "MATCH",
            `${prefix}:*`,
            "COUNT",
            1000,
          );
          cursor = result[0];
          if (result[1].length) {
            await client.del(...result[1]);
          }
        } while (cursor !== "0");
      } finally {
        client.disconnect();
        if ("close" in connection && typeof connection.close === "function") {
          await connection.close();
        }
        await database.close();
      }
    },
  };
}
