import {
  BaseEntity as MikroOrmBaseEntity,
  type Opt,
  raw,
  t,
} from "@mikro-orm/core";
import { Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
import { Field, ID, ObjectType } from "@nest-boot/graphql";
import { v7 as uuidv7 } from "uuid";

/** Application-generated identity (UUIDv7 by default) with PostgreSQL-managed timestamps. */
@ObjectType({ isAbstract: true })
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
  @Field(() => ID, {
    description:
      "The resource's unique identifier, stable across updates and renames.",
  })
  @PrimaryKey({ type: t.uuid, onCreate: () => uuidv7() })
  declare id: Opt<string>;

  @Field(() => Date, {
    description: "When the resource was created, in UTC.",
  })
  @Property({
    type: t.datetime,
    length: 3,
    defaultRaw: "statement_timestamp()",
  })
  createdAt!: Opt<Date>;

  @Field(() => Date, {
    description: "When the resource record was last updated, in UTC.",
  })
  @Property({
    type: t.datetime,
    length: 3,
    defaultRaw: "statement_timestamp()",
    onUpdate: () => raw("statement_timestamp()"),
  })
  updatedAt!: Opt<Date>;
}
