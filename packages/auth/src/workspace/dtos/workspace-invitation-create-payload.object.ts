import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Created invitation identifier without restricted relations. */
@ObjectType({
  description: "Payload returned after creating a new workspace invitation.",
})
export class WorkspaceInvitationCreatePayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the newly created workspace invitation.",
  })
  id!: string;
}
