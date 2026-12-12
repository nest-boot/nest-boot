import { ObjectType } from "@nest-boot/graphql";

import { fileConnectionDefinition } from "../connections/file.connection-definition.js";

@ObjectType({
  isAbstract: true,
  description: "A paginated connection of managed files.",
})
export class FileConnection extends fileConnectionDefinition.Connection {}
