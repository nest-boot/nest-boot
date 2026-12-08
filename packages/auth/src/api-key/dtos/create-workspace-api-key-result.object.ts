import { Field, ObjectType } from "@nest-boot/graphql";

import { WorkspaceApiKey } from "./workspace-api-key.object.js";
/** The new workspace credential and its plaintext returned once. */
@ObjectType({
  isAbstract: true,
  description:
    "Created workspace API key metadata and its one-time plaintext credential token.",
})
export class CreateWorkspaceApiKeyResult {
  @Field(() => WorkspaceApiKey, {
    description:
      "Public metadata record for the newly created workspace API key.",
  })
  entity!: WorkspaceApiKey;
  @Field(() => String, {
    description:
      "Full plaintext API key secret returned only once at creation time; store it securely.",
  })
  apiKey!: string;
}
