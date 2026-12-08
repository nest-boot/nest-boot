import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Result of leaving a workspace without relations to the removed member. */
@ObjectType({
  description:
    "Payload returned after the current user leaves the selected workspace.",
})
export class LeaveWorkspacePayload {
  /** Identifier of the removed member, not the workspace. */
  @Field(() => ID, {
    description: "UUID of the removed `WorkspaceMember` record.",
  })
  memberId!: string;
}
