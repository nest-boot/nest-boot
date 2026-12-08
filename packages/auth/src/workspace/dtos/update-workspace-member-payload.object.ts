import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Updated member identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after updating a workspace member's profile or status.",
})
export class UpdateWorkspaceMemberPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "UUID of the updated workspace member.",
  })
  id!: string;
}
