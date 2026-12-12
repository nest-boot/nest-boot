import { ArgsType } from "@nest-boot/graphql";
import type { OrderDirection } from "@nest-boot/graphql-connection";

import { fileConnectionDefinition } from "../connections/file.connection-definition.js";
import type { File } from "../entities/file.entity.js";
import type { ScopedFileWhere } from "../types/scoped-file-where.type.js";

@ArgsType()
export class FileConnectionArgs
  extends fileConnectionDefinition.ConnectionArgs
{
  /* eslint-disable nest-boot/graphql-field-config-from-types -- The builder decorates both inherited fields. These declarations only narrow their TypeScript types. */
  declare filter?: ScopedFileWhere<File> | null;
  declare orderBy?: {
    field: "id" | "filename" | "createdAt";
    direction: OrderDirection;
  } | null;
  /* eslint-enable nest-boot/graphql-field-config-from-types */
}
