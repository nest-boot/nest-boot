import { ArgsType } from "@nest-boot/graphql";

import { userConnectionDefinition } from "../connections/user.connection-definition.js";

/** Selects user records for a bulk mutation. */
@ArgsType()
export class UserBulkArgs extends userConnectionDefinition.BulkArgs {}
