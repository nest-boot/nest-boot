import { ArgsType } from "@nest-boot/graphql";

import { fileConnectionDefinition } from "../connections/file.connection-definition.js";

@ArgsType()
export class FileConnectionArgs
  extends fileConnectionDefinition.ConnectionArgs {}
