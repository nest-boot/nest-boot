import { ArgsType } from "@nest-boot/graphql";

import { customFieldDefinitionConnectionDefinition } from "../connections/custom-field-definition.connection-definition.js";

@ArgsType()
export class CustomFieldDefinitionConnectionArgs
  extends customFieldDefinitionConnectionDefinition.ConnectionArgs {}
