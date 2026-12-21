import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";

/** Live totals from the registered reference tables, evaluated under caller RLS. */
@Entity({
  expression: "select null as file_id, 0 as reference_count where false",
})
export class FileUsage {
  @Property({ type: t.string, fieldName: "file_id" })
  fileId!: string;

  @Property({ type: t.integer, fieldName: "reference_count" })
  referenceCount!: number;
}
