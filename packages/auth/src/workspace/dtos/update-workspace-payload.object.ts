import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Updated workspace identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after updating a workspace's name or URL slug.",
})
export class UpdateWorkspacePayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "UUID of the updated workspace.",
  })
  id!: string;
}
