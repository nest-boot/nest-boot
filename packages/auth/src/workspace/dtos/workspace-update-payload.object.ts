import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Updated workspace identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after updating a workspace's name or URL slug.",
})
export class WorkspaceUpdatePayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the updated workspace.",
  })
  id!: string;
}
