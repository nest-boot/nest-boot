import type { Opt, Ref } from "@mikro-orm/core";

import type { Workspace } from "../entities/workspace.entity.js";

/** Entity capability providing a workspace reference (`Opt<Ref<Workspace>>` by default, or `Ref<Workspace> | null` when nullable). */
export interface WithWorkspace<TNullable extends boolean = false> {
  workspace: true extends TNullable
    ? Ref<Workspace> | null
    : Opt<Ref<Workspace>>;
}
