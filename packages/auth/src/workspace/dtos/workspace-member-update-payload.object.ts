import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Updated member identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after updating a workspace member's profile or status.",
})
export class WorkspaceMemberUpdatePayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the updated workspace member.",
  })
  id!: string;
}
