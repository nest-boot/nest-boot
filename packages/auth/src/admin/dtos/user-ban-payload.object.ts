import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Banned user identifier without restricted user relations. */
@ObjectType({
  description: "Payload returned after banning a platform user account.",
})
export class UserBanPayload {
  /** Identifier of the affected user. */
  @Field(() => ID, {
    description: "ID of the banned user account.",
  })
  id!: string;
}
