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

// eslint-disable-next-line library-structure/no-runtime-cycle -- MikroORM resolves both sides of this bidirectional relation through deferred class callbacks.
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
@ObjectType({
  description:
    "An authenticated browser or client session associated with a user account.",
})
export class Session extends BaseEntity {
  /** Primary key (auto-generated). */
  @Field(() => ID, {
    description: "The session's unique identifier.",
  })
  declare id: Opt<string>;

  /** Unique session token used for authentication. */
  @Property({ type: t.text, lazy: true, hidden: true })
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
  @Property({ type: t.datetime, length: 3 })
  @Field(() => Date, {
    description:
      "When the session expires and stops authenticating requests, in UTC.",
  })
  expiresAt!: Date;

  /** IP address of the client that created or last used this session. */
  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "IP address of the client that created or last refreshed this session, or null if unavailable.",
  })
  ipAddress?: string | null;

  /** User-Agent header from the client that created or last used this session. */
  @Property({ type: t.text, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "HTTP `User-Agent` string of the client that created or last refreshed this session, or null if unavailable.",
  })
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
  @Field(() => Date, {
    description: "When the session was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date, {
    description: "When the session was last refreshed or updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
