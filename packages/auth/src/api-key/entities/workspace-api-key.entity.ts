import type { Opt, Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { ApiKey } from "./api-key.entity.js";

/** Credential owned by a WorkspaceMember. */
@Entity({ discriminatorValue: "workspace_member" })
export class WorkspaceApiKeyEntity extends ApiKey {
  // eslint-disable-next-line nest-boot/database-entity-property-config-from-types -- The root maps the discriminator. Initialize it for authorization before flush.
  override readonly kind: Opt<"workspace_member"> = "workspace_member";

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  declare member: Ref<WorkspaceMember>;

  /** @returns The owning WorkspaceMember reference. */
  override get owner(): Opt<Ref<WorkspaceMember>> {
    return this.member;
  }
}
