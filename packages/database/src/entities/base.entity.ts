import {
  BaseEntity as MikroOrmBaseEntity,
  type Opt,
  raw,
  t,
} from "@mikro-orm/core";
import { Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { v7 as uuidv7 } from "uuid";

/** Application-generated UUIDv7 identity with PostgreSQL-managed timestamps. */
@Entity({
  abstract: true,
  triggers: [
    {
      name: "set_updated_at",
      timing: "before",
      events: ["update"],
      body: (columns) =>
        `new."${columns.updatedAt.replaceAll('"', '""')}" := statement_timestamp(); return new;`,
    },
  ],
})
export abstract class BaseEntity extends MikroOrmBaseEntity {
  @PrimaryKey({ type: t.uuid, onCreate: () => uuidv7() })
  id: Opt<string> = uuidv7();

  @Property({
    type: t.datetime,
    length: 3,
    defaultRaw: "statement_timestamp()",
  })
  createdAt!: Opt<Date>;

  @Property({
    type: t.datetime,
    length: 3,
    defaultRaw: "statement_timestamp()",
    onUpdate: () => raw("statement_timestamp()"),
  })
  updatedAt!: Opt<Date>;
}
