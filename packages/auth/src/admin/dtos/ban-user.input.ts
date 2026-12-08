import { Field, InputType, Int } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** User-ban policy. */
@InputType({
  description:
    "Optional reason and expiration lifetime for banning a platform user account.",
})
export class BanUserInput {
  /** Optional reason recorded for the ban. */
  @ZodField((z) => z.string().max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Optional administrative reason recorded for the ban.",
  })
  reason?: string;

  /** Optional ban lifetime in seconds. */
  @ZodField((z) => z.number().int().min(1).optional())
  @Field(() => Int, {
    nullable: true,
    description:
      "Optional ban duration in positive whole seconds. Omit for a permanent ban.",
  })
  expiresIn?: number;
}
