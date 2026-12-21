import { ArgsType } from "@nest-boot/graphql";
import type { OrderDirection } from "@nest-boot/graphql-connection";

import { fileConnectionDefinition } from "../connections/file.connection-definition.js";

@ArgsType()
export class FileConnectionArgs
  extends fileConnectionDefinition.ConnectionArgs
{
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The builder decorates the inherited orderBy field.
  declare orderBy?: {
    field: "id" | "filename" | "createdAt";
    direction: OrderDirection;
  } | null;
}
