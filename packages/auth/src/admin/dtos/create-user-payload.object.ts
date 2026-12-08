import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Created user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after administratively creating a platform user account.",
})
export class CreateUserPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "UUID of the newly created user account.",
  })
  id!: string;
}
