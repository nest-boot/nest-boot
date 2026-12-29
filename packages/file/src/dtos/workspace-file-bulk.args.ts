import { ArgsType } from "@nest-boot/graphql";

import { workspaceFileConnectionDefinition } from "../connections/workspace-file.connection-definition.js";

/** Selects workspace files for a bulk mutation. */
@ArgsType()
export class WorkspaceFileBulkArgs
  extends workspaceFileConnectionDefinition.BulkArgs {}
