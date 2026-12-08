import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Permission-updated user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after replacing explicit platform permissions on a user account.",
})
export class SetUserPermissionsPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "UUID of the user account whose permissions were updated.",
  })
  id!: string;
}
