import { ArgsType } from "@nest-boot/graphql";

import { BulkArgs } from "../connections/user-api-key.connection-definition.js";

/** Selects user api key records for a bulk mutation. */
@ArgsType()
export class UserApiKeyBulkArgs extends BulkArgs {}
