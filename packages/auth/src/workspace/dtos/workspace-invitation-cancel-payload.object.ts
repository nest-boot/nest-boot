import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Canceled invitation identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after canceling a pending workspace invitation.",
})
export class WorkspaceInvitationCancelPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the canceled workspace invitation.",
  })
  id!: string;
}
