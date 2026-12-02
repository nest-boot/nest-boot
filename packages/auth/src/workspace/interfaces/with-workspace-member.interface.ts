import type { Opt, Ref } from "@mikro-orm/core";

import type { WorkspaceMember } from "../entities/workspace-member.entity.js";

/** Entity capability providing a workspace member reference (`Opt<Ref<WorkspaceMember>>` by default, or `Ref<WorkspaceMember> | null` when nullable). */
export interface WithWorkspaceMember<TNullable extends boolean = false> {
  workspaceMember: true extends TNullable
    ? Ref<WorkspaceMember> | null
    : Opt<Ref<WorkspaceMember>>;
}
