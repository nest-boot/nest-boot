import { type EntityClass, EntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";

import { entities, Workspace, workspaceEntities } from "../../src/index.js";

/** Fixed UUID for the shared boundary workspace fixture used across auth RLS e2e tests. */
export const AUTH_RLS_BOUNDARY_WORKSPACE_ID =
  "00000000-0000-4000-8000-000000000001";

/**
 * Initializes an in-memory PGlite MikroORM instance configured with RLS roles and the boundary workspace fixture.
 * @param extraEntities - Optional feature entities included in the test schema.
 * @returns The initialized MikroORM instance.
 */
export async function createAuthRlsOrm(
  extraEntities: EntityClass<object>[] = [],
): Promise<MikroORM> {
  const orm = await MikroORM.init({
    context: () =>
      RequestContext.isActive() ? RequestContext.get(EntityManager) : undefined,
    metadataCache: { enabled: false },
    dbName: "memory://",
    entities: [...entities, ...workspaceEntities, ...extraEntities],
  });
  await orm.em.execute("create role anonymous nologin noinherit");
  await orm.em.execute("create role authenticated nologin noinherit");
  await orm.em.execute("grant anonymous, authenticated to current_user");
  await orm.em.execute(
    "grant usage on schema public to anonymous, authenticated",
  );
  await orm.em.execute(
    "alter default privileges in schema public grant all on tables to anonymous, authenticated",
  );
  await orm.em.execute(
    "alter default privileges in schema public grant all on sequences to anonymous, authenticated",
  );
  await orm.schema.create();
  await orm.em.fork().insert(Workspace, {
    id: AUTH_RLS_BOUNDARY_WORKSPACE_ID,
    name: "Workspace boundary fixture",
    slug: "workspace-boundary-fixture",
  });
  return orm;
}
