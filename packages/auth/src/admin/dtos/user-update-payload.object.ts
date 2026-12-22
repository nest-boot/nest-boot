import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Updated user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after administratively updating a platform user account.",
})
export class UserUpdatePayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "ID of the updated user account.",
  })
  id!: string;
}
