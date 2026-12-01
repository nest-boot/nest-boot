import type { Opt, Ref } from "@mikro-orm/core";

import type { Workspace } from "../entities/workspace.entity.js";

/** Entity capability providing a required workspace reference with session default. */
export interface WithWorkspace {
  workspace: Opt<Ref<Workspace>>;
}
