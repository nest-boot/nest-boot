import { ObjectType } from "@nest-boot/graphql";

import { jobConnectionDefinition } from "../connections/job.connection-definition.js";

/** Cross-queue Job records within the current authorized scope. */
@ObjectType()
export class JobConnection extends jobConnectionDefinition.Connection {}
