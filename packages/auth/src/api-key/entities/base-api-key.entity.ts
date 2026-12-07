import { type Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import type { User } from "../../core/entities/user.entity.js";
import type { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import type { SystemAccount } from "./system-account.entity.js";

/** Abstract persistence base for feature-specific owner and audit actor mappings. */
@Entity({ abstract: true })
export abstract class BaseApiKey extends BaseEntity {
  /** User, workspace member or independent system account that owns the credential. */
  owner!: Ref<User | WorkspaceMember | SystemAccount>;

  /* eslint-disable nest-boot/database-entity-property-config-from-types -- Feature-dependent actor foreign keys are registered dynamically by createBaseApiKeySchema so disabled scopes do not pull unused entities into ORM metadata. */
  /** User recorded as creator for personal and system credentials. */
  createdByUser?: Ref<User> | null = null;

  /** Workspace member recorded as creator for workspace credentials. */
  createdByWorkspaceMember?: Ref<WorkspaceMember> | null = null;

  /** User recorded for the latest management edit on personal and system credentials. */
  lastModifiedByUser?: Ref<User> | null = null;

  /** Workspace member recorded for the latest management edit on workspace credentials. */
  lastModifiedByWorkspaceMember?: Ref<WorkspaceMember> | null = null;

  /** User recorded when permanently revoking a personal or system credential. */
  revokedByUser?: Ref<User> | null = null;

  /** Workspace member recorded when permanently revoking a workspace credential. */
  revokedByWorkspaceMember?: Ref<WorkspaceMember> | null = null;
  /* eslint-enable nest-boot/database-entity-property-config-from-types */
}
