import { ObjectType } from "@nest-boot/graphql";

import { customFieldDefinitionConnectionDefinition } from "../connections/custom-field-definition.connection-definition.js";

@ObjectType({
  description:
    "A paginated connection of workspace custom field definitions and pagination metadata.",
})
export class CustomFieldDefinitionConnection
  extends customFieldDefinitionConnectionDefinition.Connection {}
