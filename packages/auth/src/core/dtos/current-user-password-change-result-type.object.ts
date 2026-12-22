import { Field, ObjectType } from "@nest-boot/graphql";

/** Password change result. */
@ObjectType({
  description: "Result returned after changing the current user's password.",
})
export class CurrentUserPasswordChangeResultType {
  /** Replacement session token when other sessions were revoked. */
  @Field(() => String, {
    nullable: true,
    description:
      "Replacement session token issued when `revokeOtherSessions` is enabled, or null otherwise.",
  })
  token!: string | null;
}
