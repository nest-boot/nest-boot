import { Field, ObjectType } from "@nest-boot/graphql";

import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
/** The new workspace credential and its plaintext returned once. */
@ObjectType({
  isAbstract: true,
  description:
    "Created workspace API key metadata and its one-time plaintext credential token.",
})
export class WorkspaceApiKeyCreateResult {
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- ApiKeyRecord omits the hash while retaining the GraphQL entity type.
  @Field(() => WorkspaceApiKey, {
    description:
      "Public metadata record for the newly created workspace API key.",
  })
  entity!: ApiKeyRecord<WorkspaceApiKey>;
  @Field(() => String, {
    description:
      "Full plaintext API key secret returned only once at creation time; store it securely.",
  })
  apiKey!: string;
}
