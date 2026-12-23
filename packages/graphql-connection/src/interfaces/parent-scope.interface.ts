import type { BaseEntity } from "@nest-boot/database";

/** Parent collection requested by a nested page or count. */
export interface ParentScope {
  parent: BaseEntity;
  collection: string;
}
