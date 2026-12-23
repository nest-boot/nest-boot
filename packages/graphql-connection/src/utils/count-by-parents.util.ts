import { type EntityKey, type ObjectQuery, sql } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { BaseEntity } from "@nest-boot/database";

import { Count } from "../objects/count.object.js";
import { ConnectionClass } from "../types/index.js";
import { getConnectionMetadata } from "./get-connection-metadata.util.js";
import { parentQuery } from "./parent-query.util.js";

/**
 * Counts at most one extra row per parent to distinguish exact and capped counts.
 * @template Entity - Connection node.
 * @param em - Manager for the current scope.
 * @param connection - Connection definition.
 * @param field - Node relation back to the parent.
 * @param ids - Distinct parent IDs.
 * @param where - Final count condition.
 * @returns Counts in parent order, including zeroes.
 */
export async function countByParents<Entity extends BaseEntity>(
  em: SqlEntityManager,
  connection: ConnectionClass<Entity>,
  field: EntityKey<Entity>,
  ids: readonly string[],
  where: ObjectQuery<Entity>,
): Promise<Count[]> {
  const metadata = getConnectionMetadata(connection);
  await em.tryFlush(metadata.entityClass, {});
  const query = parentQuery(em, metadata.entityClass, field, ids, where, {
    count: true,
    limit: Count.limit + 1,
  });
  const rows = await query
    .select([sql.ref("pk.id"), sql.ref("page.count")])
    .execute<{ id: string | bigint; count: string | number }[]>("all", false);
  const counts = new Map(
    rows.map((row) => [String(row.id), Number(row.count)]),
  );
  return ids.map((id) => Count.from(counts.get(id) ?? 0));
}
