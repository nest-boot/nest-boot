import { ArgsType } from "@nest-boot/graphql";

import { ConnectionArgs } from "../connections/user-api-key.connection-definition.js";

/**
 * API key pagination arguments.
 */
@ArgsType()
export class UserApiKeyConnectionArgs extends ConnectionArgs {}
