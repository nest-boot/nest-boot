import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Permission-updated member identifier without restricted relations. */
@ObjectType({
  description:
    "Payload returned after replacing explicit workspace permissions on a member.",
})
export class WorkspaceMemberPermissionsSetPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "ID of the workspace member whose permissions were updated.",
  })
  id!: string;
}
