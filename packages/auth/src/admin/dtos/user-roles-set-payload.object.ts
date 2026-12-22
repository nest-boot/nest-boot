import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Role-updated user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after replacing platform roles on a user account.",
})
export class UserRolesSetPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "ID of the user account whose roles were updated.",
  })
  id!: string;
}
