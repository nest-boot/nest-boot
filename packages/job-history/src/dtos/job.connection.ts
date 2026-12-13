import { ObjectType } from "@nest-boot/graphql";

import { jobConnectionDefinition } from "../connections/job.connection-definition.js";

/** Cross-queue Job records within the current authorized scope. */
@ObjectType({
  description:
    "A paginated connection of background queue jobs and pagination metadata.",
})
export class JobConnection extends jobConnectionDefinition.Connection {}
