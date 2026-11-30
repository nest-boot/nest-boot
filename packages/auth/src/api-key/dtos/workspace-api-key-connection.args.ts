import { ArgsType } from "@nest-boot/graphql";

import { ConnectionArgs } from "../connections/workspace-api-key.connection-definition.js";

/**
 * API key pagination arguments.
 */
@ArgsType()
export class WorkspaceApiKeyConnectionArgs extends ConnectionArgs {}
