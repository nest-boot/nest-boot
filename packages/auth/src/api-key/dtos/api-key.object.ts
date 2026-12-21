import type { Ref } from "@mikro-orm/core";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import type { ApiKeyData } from "../types/api-key-data.type.js";

/** Public credential metadata, independent of ORM persistence and credential hashes. */
@ObjectType({ isAbstract: true })
export abstract class ApiKeyObject {
  /** Stable credential identifier. */
  @Field(() => ID, {
    description: "The API key's unique UUIDv7 identifier.",
  })
  declare id: string;
  /** Display name. */
  @Field(() => String, {
    description: "Human-readable label identifying the API key.",
  })
  declare name: string;
  /** Recognizable beginning of the credential. */
  @Field(() => String, {
    nullable: true,
    description:
      "Non-secret leading characters of the API key shown for identification, or null if unavailable.",
  })
  declare start?: string | null;
  /** Public credential prefix. */
  @Field(() => String, {
    nullable: true,
    description:
      "Public prefix prepended to the API key token (such as `nb_`), or null if none was configured.",
  })
  declare prefix?: string | null;
  /** Latest management change timestamp; unaffected by credential usage tracking. */
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key's metadata or permissions were last modified, in UTC. Null if unmodified since creation; unaffected by key usage.",
  })
  declare lastModifiedAt: Date | null;
  /** Permanent revocation timestamp. */
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key was permanently revoked, in UTC. Null while active; revoked keys cannot be re-enabled.",
  })
  declare revokedAt: Date | null;
  /** Owner-specific grants, exposed with the concrete DTO's enum. */
  @HideField()
  declare permissions: string[];
  /** Credential creation time. */
  @Field(() => Date, {
    description: "When the API key was created, in UTC.",
  })
  declare createdAt: Date;
  /** Last metadata change. */
  @Field(() => Date, {
    description: "When the API key record was last updated, in UTC.",
  })
  declare updatedAt: Date;
  /** Last successful use. */
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key was last used to authenticate a request, in UTC. Null if never used.",
  })
  declare lastUsedAt?: Date | null;
  /** Optional expiration. */
  @Field(() => Date, {
    nullable: true,
    description:
      "When the API key expires and stops authenticating requests, in UTC. Null if the key does not expire.",
  })
  declare expiresAt?: Date | null;
  /** Internal user creator reference for personal and system credentials. */
  @HideField()
  declare createdByUser?: Ref<User> | null;
  /** Internal workspace-member creator reference for workspace credentials. */
  @HideField()
  declare createdByWorkspaceMember?: Ref<WorkspaceMember> | null;
  /** Internal user modifier reference for personal and system credentials. */
  @HideField()
  declare lastModifiedByUser?: Ref<User> | null;
  /** Internal workspace-member modifier reference for workspace credentials. */
  @HideField()
  declare lastModifiedByWorkspaceMember?: Ref<WorkspaceMember> | null;
  /** Internal user revoker reference for personal and system credentials. */
  @HideField()
  declare revokedByUser?: Ref<User> | null;
  /** Internal workspace-member revoker reference for workspace credentials. */
  @HideField()
  declare revokedByWorkspaceMember?: Ref<WorkspaceMember> | null;
  /**
   * Copies only public metadata.
   * @param data - Persisted credential metadata, when constructing a response.
   */
  constructor(data?: ApiKeyData) {
    if (data) {
      const {
        id,
        name,
        start,
        prefix,
        lastModifiedAt,
        revokedAt,
        createdAt,
        updatedAt,
        lastUsedAt,
        expiresAt,
        createdByUser,
        createdByWorkspaceMember,
        lastModifiedByUser,
        lastModifiedByWorkspaceMember,
        revokedByUser,
        revokedByWorkspaceMember,
      } = data;
      Object.assign(this, {
        id,
        name,
        start,
        prefix,
        lastModifiedAt: lastModifiedAt ?? null,
        revokedAt,
        createdAt,
        updatedAt,
        lastUsedAt,
        expiresAt,
        createdByUser: createdByUser ?? null,
        createdByWorkspaceMember: createdByWorkspaceMember ?? null,
        lastModifiedByUser: lastModifiedByUser ?? null,
        lastModifiedByWorkspaceMember: lastModifiedByWorkspaceMember ?? null,
        revokedByUser: revokedByUser ?? null,
        revokedByWorkspaceMember: revokedByWorkspaceMember ?? null,
        permissions: [...data.permissions],
      });
    }
  }
}
