import { Field, ObjectType } from "@nest-boot/graphql";

import { UserApiKey } from "./user-api-key.object.js";
/** The new user credential and its plaintext returned once. */
@ObjectType({
  isAbstract: true,
  description:
    "Created personal API key metadata and its one-time plaintext credential token.",
})
export class CreateUserApiKeyResult {
  @Field(() => UserApiKey, {
    description: "Public metadata record for the newly created user API key.",
  })
  entity!: UserApiKey;
  @Field(() => String, {
    description:
      "Full plaintext API key secret returned only once at creation time; store it securely.",
  })
  apiKey!: string;
}
