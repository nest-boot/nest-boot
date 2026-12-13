import { ArgsType } from "@nest-boot/graphql";

import { jobConnectionDefinition } from "../connections/job.connection-definition.js";

/** Cursor pagination, filters and creation-time ordering for visible jobs. */
@ArgsType()
export class JobConnectionArgs extends jobConnectionDefinition.ConnectionArgs {}
