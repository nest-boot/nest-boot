import { Field, ObjectType } from "@nest-boot/graphql";

import { UserApiKey } from "../entities/user-api-key.entity.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
/** The new user credential and its plaintext returned once. */
@ObjectType({
  isAbstract: true,
  description:
    "Created personal API key metadata and its one-time plaintext credential token.",
})
export class UserApiKeyCreateResult {
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- ApiKeyRecord omits the hash while retaining the GraphQL entity type.
  @Field(() => UserApiKey, {
    description: "Public metadata record for the newly created user API key.",
  })
  entity!: ApiKeyRecord<UserApiKey>;
  @Field(() => String, {
    description:
      "Full plaintext API key secret returned only once at creation time; store it securely.",
  })
  apiKey!: string;
}
