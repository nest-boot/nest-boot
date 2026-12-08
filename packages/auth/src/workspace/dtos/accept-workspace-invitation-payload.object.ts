import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Accepted invitation identifiers without private or workspace-scoped relations. */
@ObjectType({
  description:
    "Identifiers of the accepted invitation, created membership, and target workspace returned after accepting an invitation.",
})
export class AcceptWorkspaceInvitationPayload {
  /** Identifier of the accepted invitation. */
  @Field(() => ID, {
    description: "UUID of the accepted workspace invitation.",
  })
  id!: string;

  /** Identifier of the resulting workspace membership. */
  @Field(() => ID, {
    description: "UUID of the newly created `WorkspaceMember` record.",
  })
  memberId!: string;

  /** Workspace to select in subsequent requests. */
  @Field(() => ID, {
    description: "UUID of the workspace that the caller joined.",
  })
  workspaceId!: string;
}
