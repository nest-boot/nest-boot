import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Created invitation identifier without restricted relations. */
@ObjectType({
  description: "Payload returned after creating a new workspace invitation.",
})
export class CreateWorkspaceInvitationPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "UUID of the newly created workspace invitation.",
  })
  id!: string;
}
