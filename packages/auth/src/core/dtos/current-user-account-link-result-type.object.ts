import { Field, ObjectType } from "@nest-boot/graphql";

/** Provider authorization target returned when linking an account. */
@ObjectType({
  description:
    "Authorization redirect target returned when linking an external social or OpenID Connect provider to the current user.",
})
export class CurrentUserAccountLinkResultType {
  /** Provider authorization URL. */
  @Field(() => String, {
    description:
      "External identity provider authorization URL to initiate the linking handshake.",
  })
  url!: string;

  /** Whether the browser should navigate to the provider URL. */
  @Field(() => Boolean, {
    description: "Whether the client should redirect the user to `url`.",
  })
  redirect!: boolean;
}
