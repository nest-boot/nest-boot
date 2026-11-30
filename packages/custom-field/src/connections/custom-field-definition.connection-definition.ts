import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { CustomFieldDefinition } from "../entities/custom-field-definition.entity.js";

export const customFieldDefinitionConnectionDefinition: ConnectionBuildResult<CustomFieldDefinition> =
  new ConnectionBuilder(CustomFieldDefinition)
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
      type: "date",
      sortable: true,
      filterable: false,
    })
    .addField({
      field: "updated_at",
      replacement: "updatedAt",
      type: "date",
      sortable: true,
      filterable: false,
    })
    .build();
