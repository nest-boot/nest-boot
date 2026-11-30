import { ObjectType } from "@nest-boot/graphql";

import { Connection } from "../connections/workspace-api-key.connection-definition.js";

/**
 * A page of visible API keys.
 */
@ObjectType({ isAbstract: true })
export class WorkspaceApiKeyConnection extends Connection {}
