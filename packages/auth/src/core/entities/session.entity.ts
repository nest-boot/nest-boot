import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { User } from "./user.entity.js";

/** Built-in Session entity with authentication persistence and access policies. */
@Entity({
  policies: [
    {
      name: "session_select_policy",
      command: "select",
      roles: ["authenticated"],
      // Services authorize own-session and administrative reads.
      using: "true",
    },
  ],
})
@ObjectType()
export class Session extends BaseEntity {
  /** Primary key (UUID v7, auto-generated). */
  @Field(() => ID)
  declare id: Opt<string>;

  /** Unique session token used for authentication. */
  @Property({ type: t.text })
  @Unique()
  @HideField()
  token!: string;

  /** User that owns this record. */
  @Index()
  @ManyToOne(() => User, {
    fieldName: "user_id",
    ref: true,
    deleteRule: "cascade",
  })
  @HideField()
  user!: Ref<User>;

  /** Timestamp when the session expires. */
  @Property({ type: t.datetime })
  @Field(() => Date)
  expiresAt!: Date;

  /** IP address of the client that created or last used this session. */
  @Property({ type: t.text, nullable: true })
  @Field(() => String, { nullable: true })
  ipAddress?: string | null;

  /** User-Agent header from the client that created or last used this session. */
  @Property({ type: t.text, nullable: true })
  @Field(() => String, { nullable: true })
  userAgent?: string | null;

  /** Administrator that created this impersonation session. */
  @ManyToOne(() => User, {
    ref: true,
    fieldName: "impersonated_by_id",
    nullable: true,
    deleteRule: "cascade",
  })
  impersonatedBy?: Ref<User> | null;

  /** Timestamp when the session was created. */
  @Field(() => Date)
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
