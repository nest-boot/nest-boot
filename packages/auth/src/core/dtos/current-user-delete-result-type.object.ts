import { Field, ObjectType } from "@nest-boot/graphql";

/** User deletion result. */
@ObjectType({
  description:
    "Outcome of a self-service request to delete the current user account.",
})
export class CurrentUserDeleteResultType {
  /** Account-deletion result message. */
  @Field(() => String, {
    description:
      "Human-readable status message describing whether deletion completed or awaits verification.",
  })
  message!: string;

  /** Whether the deletion request was accepted. */
  @Field(() => Boolean, {
    description: "Whether the account deletion request succeeded.",
  })
  success!: boolean;
}
