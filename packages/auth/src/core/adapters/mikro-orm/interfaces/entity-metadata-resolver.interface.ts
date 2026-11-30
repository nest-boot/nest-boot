import type { EntityClass } from "@mikro-orm/core";

import type { EntityRecord } from "../types/entity-record.type.js";

export interface EntityMetadataResolver {
  getColumnName(model: string, field: string): string;
  getEntityClass(model: string): EntityClass<object>;
  getPropertyName(model: string, field: string): string;
  toAdapterRecord(model: string, entity: object): object;
  toEntityData(model: string, data: object): EntityRecord;
}
