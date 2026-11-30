import { ObjectType } from "@nest-boot/graphql";

import { Connection } from "../connections/user-api-key.connection-definition.js";

/**
 * A page of visible API keys.
 */
@ObjectType({ isAbstract: true })
export class UserApiKeyConnection extends Connection {}
