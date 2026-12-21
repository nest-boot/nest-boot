import { ArgsType } from "@nest-boot/graphql";
import type { OrderDirection } from "@nest-boot/graphql-connection";

import { userFileConnectionDefinition } from "../connections/user-file.connection-definition.js";
import type { UserFile } from "../entities/user-file.entity.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";

@ArgsType()
export class ReferencedUserFileConnectionArgs
  extends userFileConnectionDefinition.ConnectionArgs
{
  /* eslint-disable nest-boot/graphql-field-config-from-types -- The builder decorates both inherited fields. These declarations only narrow their TypeScript types. */
  declare filter?: ScopedFileWhere<UserFile> | null;
  declare orderBy?: {
    field: "id" | "filename" | "createdAt";
    direction: OrderDirection;
  } | null;
  /* eslint-enable nest-boot/graphql-field-config-from-types */
}
