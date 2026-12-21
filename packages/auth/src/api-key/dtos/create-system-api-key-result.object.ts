import { Field, ObjectType } from "@nest-boot/graphql";

import { SystemApiKey } from "../entities/system-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
/** The new system credential and its plaintext returned once. */
@ObjectType({
  isAbstract: true,
  description:
    "Created system-account API key metadata and its one-time plaintext credential token.",
})
export class CreateSystemApiKeyResult {
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- ApiKeyRecord omits the hash while retaining the GraphQL entity type.
  @Field(() => SystemApiKey, {
    description: "Public metadata record for the newly created system API key.",
  })
  entity!: ApiKeyRecord<SystemApiKey>;
  @Field(() => String, {
    description:
      "Full plaintext API key secret returned only once at creation time; store it securely.",
  })
  apiKey!: string;
}
