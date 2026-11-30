import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { Job as JobEntity } from "../entities/job.entity.js";

export const jobConnectionDefinition: ConnectionBuildResult<JobEntity> =
  new ConnectionBuilder(JobEntity)
    .addField({ field: "id", type: "string", sortable: false })
    .addField({
      field: "queue",
      type: "string",
      filterable: true,
    })
    .addField({
      field: "name",
      type: "string",
      filterable: true,
      searchable: true,
    })
    .addField({
      field: "status",
      type: "string",
      filterable: true,
    })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "date",
      filterable: true,
      sortable: true,
    })
    .build();
