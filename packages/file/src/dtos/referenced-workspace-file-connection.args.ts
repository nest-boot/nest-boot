import { ArgsType } from "@nest-boot/graphql";
import type { OrderDirection } from "@nest-boot/graphql-connection";

import { workspaceFileConnectionDefinition } from "../connections/workspace-file.connection-definition.js";
import type { WorkspaceFile } from "../entities/workspace-file.entity.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";

@ArgsType()
export class ReferencedWorkspaceFileConnectionArgs
  extends workspaceFileConnectionDefinition.ConnectionArgs
{
  /* eslint-disable nest-boot/graphql-field-config-from-types -- The builder decorates both inherited fields. These declarations only narrow their TypeScript types. */
  declare filter?: ScopedFileWhere<WorkspaceFile> | null;
  declare orderBy?: {
    field: "id" | "filename" | "createdAt";
    direction: OrderDirection;
  } | null;
  /* eslint-enable nest-boot/graphql-field-config-from-types */
}
