import { EntityManager } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { RequestContext } from "@nest-boot/request-context";

/** @returns The manager resolved by the request's EntityManager. */
export function getConnectionEntityManager(): SqlEntityManager {
  return RequestContext.getOrThrow(
    EntityManager,
  ).getContext() as SqlEntityManager;
}
