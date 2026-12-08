import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Role-updated user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after replacing platform roles on a user account.",
})
export class SetUserRolesPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "UUID of the user account whose roles were updated.",
  })
  id!: string;
}
