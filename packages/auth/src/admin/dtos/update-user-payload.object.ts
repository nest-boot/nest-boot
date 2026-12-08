import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Updated user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after administratively updating a platform user account.",
})
export class UpdateUserPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "UUID of the updated user account.",
  })
  id!: string;
}
