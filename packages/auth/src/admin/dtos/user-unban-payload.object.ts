import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Unbanned user identifier without restricted user relations. */
@ObjectType({
  description:
    "Payload returned after lifting a ban on a platform user account.",
})
export class UserUnbanPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "ID of the unbanned user account.",
  })
  id!: string;
}
