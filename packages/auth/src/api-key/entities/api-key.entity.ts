import { type Opt, type OptionalProps, type Ref, t } from "@mikro-orm/core";
import {
  Check,
  Entity,
  Enum,
  Index,
  Property,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity, SearchableProperty } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import type { User } from "../../core/entities/user.entity.js";
import type { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { quoteSqlIdentifier } from "../utils/quote-sql-identifier.util.js";
import type { SystemAccount } from "./system-account.entity.js";

/** Single-table root for credentials with a globally unique hash. */
@ObjectType({ isAbstract: true })
@Entity({ abstract: true, discriminator: "kind" })
@Check<typeof ApiKey>({
  name: "api_key_revoked_by_check",
  expression: (columns) => {
    const actors = [
      columns.revokedByUser,
      columns.revokedByWorkspaceMember,
    ].flatMap((column) =>
      column ? [`${quoteSqlIdentifier(column)} is null`] : [],
    );
    const condition =
      actors.length === 1 ? actors[0] : `(${actors.join(" and ")})`;
    return `${quoteSqlIdentifier(columns.revokedAt)} is not null or ${condition}`;
  },
})
@Check<typeof ApiKey>({
  name: "api_key_last_modified_by_check",
  expression: (columns) => {
    const actors = [
      columns.lastModifiedByUser,
      columns.lastModifiedByWorkspaceMember,
    ].flatMap((column) =>
      column ? [`${quoteSqlIdentifier(column)} is null`] : [],
    );
    const condition =
      actors.length === 1 ? actors[0] : `(${actors.join(" and ")})`;
    return `${quoteSqlIdentifier(columns.lastModifiedAt)} is not null or ${condition}`;
  },
})
@Index({ properties: ["key"] })
@Index({ properties: ["prefix"] })
@Index({ properties: ["createdAt"] })
export abstract class ApiKey extends BaseEntity {
  // Keep kind a plain literal for narrowing while making it optional in em.create().
  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types, nest-boot/graphql-field-config-from-types -- Type-only MikroORM marker.
  declare [OptionalProps]?: "kind";

  @Enum({ type: t.string })
  @HideField()
  declare readonly kind: "user" | "workspace_member" | "system_account";

  // Entities and metadata snapshots share a prototype. An instanceof check
  // establishes the subtype, but cannot establish that its hash was loaded.
  declare static readonly [Symbol.hasInstance]: <
    T extends { prototype: unknown },
  >(
    this: T,
    value: unknown,
  ) => value is T["prototype"] extends ApiKey
    ? ApiKeyRecord<T["prototype"]>
    : T["prototype"];

  @Field(() => ID, {
    description: "The API key's unique identifier.",
  })
  declare id: Opt<string>;

  /* eslint-disable nest-boot/database-entity-property-config-from-types -- The enabled subtypes and createApiKeySchema map these relations. */
  @HideField()
  declare user: Ref<User> | undefined;
  @HideField()
  declare member: Ref<WorkspaceMember> | undefined;
  @HideField()
  declare systemAccount: Ref<SystemAccount> | undefined;

  /** User recorded as creator for personal and system credentials. */
  @HideField()
  createdByUser?: Ref<User> | null = null;

  /** Workspace member recorded as creator for workspace credentials. */
  @HideField()
  createdByWorkspaceMember?: Ref<WorkspaceMember> | null = null;

  /** User recorded for the latest management edit on personal and system credentials. */
  @HideField()
  lastModifiedByUser?: Ref<User> | null = null;

  /** Workspace member recorded for the latest management edit on workspace credentials. */
  @HideField()
  lastModifiedByWorkspaceMember?: Ref<WorkspaceMember> | null = null;

  /** User recorded when permanently revoking a personal or system credential. */
  @HideField()
  revokedByUser?: Ref<User> | null = null;

  /** Workspace member recorded when permanently revoking a workspace credential. */
  @HideField()
  revokedByWorkspaceMember?: Ref<WorkspaceMember> | null = null;
  /* eslint-enable nest-boot/database-entity-property-config-from-types */

  /**
   * Scope-appropriate creator reference (`User` or `WorkspaceMember`).
   * @returns Creator reference for this credential scope, or null.
   */
  get createdBy(): Ref<User> | Ref<WorkspaceMember> | null {
    return this.createdByWorkspaceMember ?? this.createdByUser ?? null;
  }

  /**
   * Scope-appropriate modifier reference (`User` or `WorkspaceMember`).
   * @returns Latest modifier reference for this credential scope, or null.
   */
  get lastModifiedBy(): Ref<User> | Ref<WorkspaceMember> | null {
    return (
      this.lastModifiedByWorkspaceMember ?? this.lastModifiedByUser ?? null
    );
  }

  /**
   * Scope-appropriate revoker reference (`User` or `WorkspaceMember`).
   * @returns Revoker reference for this credential scope, or null.
   */
  get revokedBy(): Ref<User> | Ref<WorkspaceMember> | null {
    return this.revokedByWorkspaceMember ?? this.revokedByUser ?? null;
  }

  /** API-key display name. */
  @Property({ type: t.string })
  @Field(() => String, {
    description: "Human-readable label identifying the API key.",
  })
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Starting characters retained for recognition in user interfaces. */
  @Property({ type: t.string, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Non-secret leading characters of the API key shown for identification, or null if unavailable.",
  })
  start?: string | null = null;

  /** Public prefix embedded in the plaintext key. */
  @Property({ type: t.string, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Public prefix prepended to the API key token (such as `nb_`), or null if none was configured.",
  })
  prefix?: string | null = null;

  /** SHA-256 hash of the complete plaintext API key. */
  @Property({ type: t.text, unique: true, hidden: true })
  @HideField()
  key!: string;

  /** Timestamp of the latest management change; unaffected by credential usage tracking. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key's metadata or permissions were last modified, in UTC. Null if unmodified since creation; unaffected by key usage.",
  })
  lastModifiedAt: Date | null = null;

  /** Permanent revocation timestamp; null means the key has not been revoked. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key was permanently revoked, in UTC. Null while active; revoked keys cannot be re-enabled.",
  })
  revokedAt: Date | null = null;

  /** Operations that this API key may perform. */
  @Property({ type: t.array, defaultRaw: "'{}'" })
  @HideField()
  permissions: Opt<string[]> = [];

  /** Last successful usage timestamp. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key was last used to authenticate a request, in UTC. Null if never used.",
  })
  lastUsedAt?: Date | null = null;

  /** Expiration timestamp; `null` means the key does not expire. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key expires and stops authenticating requests, in UTC. Null if the key does not expire.",
  })
  expiresAt?: Date | null = null;
}
