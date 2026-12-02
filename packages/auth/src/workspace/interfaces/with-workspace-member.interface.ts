import type { Opt, Ref } from "@mikro-orm/core";

import type { WorkspaceMember } from "../entities/workspace-member.entity.js";

/** Entity capability providing a required workspace member reference with session default. */
export interface WithWorkspaceMember {
  workspaceMember: Opt<Ref<WorkspaceMember>>;
}
