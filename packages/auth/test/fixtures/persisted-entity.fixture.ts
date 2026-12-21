import { randomUUID } from "node:crypto";

import type { BaseEntity } from "@nest-boot/database";

/**
 * Simulates fields PostgreSQL returns after inserting a row in service unit tests.
 * @param entity - The transient unit-test entity.
 * @returns The entity with simulated persisted defaults.
 */
export function persistedEntity<T extends BaseEntity>(entity: T): T {
  return Object.assign(entity, {
    id: entity.id ?? randomUUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}
