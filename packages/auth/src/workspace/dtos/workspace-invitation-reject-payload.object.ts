import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Rejected invitation identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after declining a pending workspace invitation.",
})
export class WorkspaceInvitationRejectPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the rejected workspace invitation.",
  })
  id!: string;
}
