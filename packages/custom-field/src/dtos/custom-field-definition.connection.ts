import { ObjectType } from "@nest-boot/graphql";

import { customFieldDefinitionConnectionDefinition } from "../connections/custom-field-definition.connection-definition.js";

@ObjectType()
export class CustomFieldDefinitionConnection
  extends customFieldDefinitionConnectionDefinition.Connection {}
