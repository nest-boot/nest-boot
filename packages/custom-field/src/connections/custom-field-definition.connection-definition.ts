import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";

export const customFieldDefinitionConnectionDefinition = new ConnectionBuilder(
  CustomFieldDefinition,
)
  .addField({
    field: "key",
    type: "string",
    searchable: true,
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "name",
    type: "string",
    searchable: true,
    filterable: true,
    sortable: true,
  })
  .addField({ field: "type", type: "string", filterable: true })
  .addField({
    field: "position",
    type: "string",
    sortable: true,
    filterable: false,
  })
  .addField({
    field: "created_at",
    replacement: "createdAt",
    type: "datetime",
    sortable: true,
    filterable: true,
  })
  .addField({
    field: "updated_at",
    replacement: "updatedAt",
    type: "datetime",
    sortable: true,
    filterable: true,
  })
  .build();
