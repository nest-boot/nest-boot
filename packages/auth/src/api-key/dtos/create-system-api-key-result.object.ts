import { Field, ObjectType } from "@nest-boot/graphql";

import { SystemApiKey } from "./system-api-key.object.js";
/** The new system credential and its plaintext returned once. */
@ObjectType({
  isAbstract: true,
  description:
    "Created system-account API key metadata and its one-time plaintext credential token.",
})
export class CreateSystemApiKeyResult {
  @Field(() => SystemApiKey, {
    description: "Public metadata record for the newly created system API key.",
  })
  entity!: SystemApiKey;
  @Field(() => String, {
    description:
      "Full plaintext API key secret returned only once at creation time; store it securely.",
  })
  apiKey!: string;
}
