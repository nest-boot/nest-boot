import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Added member identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after directly adding a member to a workspace.",
})
export class WorkspaceMemberAddPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the newly created workspace member.",
  })
  id!: string;
}
