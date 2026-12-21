import type { Ref } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";

import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { ApiKey } from "./api-key.entity.js";

/** Credential owned by a WorkspaceMember. */
@Entity({ discriminatorValue: "workspace_member" })
export class WorkspaceApiKeyEntity extends ApiKey {
  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  declare member: Ref<WorkspaceMember>;
}
