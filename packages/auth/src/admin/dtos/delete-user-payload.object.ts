import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Deleted user identifier without relations to the deleted entity. */
@ObjectType({
  description:
    "Payload returned after permanently deleting a platform user account.",
})
export class DeleteUserPayload {
  /** Identifier of the deleted user. */
  @Field(() => ID, {
    description: "UUID of the deleted user account.",
  })
  id!: string;
}
