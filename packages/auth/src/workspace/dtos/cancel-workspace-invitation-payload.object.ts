import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Canceled invitation identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after canceling a pending workspace invitation.",
})
export class CancelWorkspaceInvitationPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "UUID of the canceled workspace invitation.",
  })
  id!: string;
}
