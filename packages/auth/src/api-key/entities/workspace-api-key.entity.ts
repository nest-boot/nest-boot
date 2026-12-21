import { type Opt, type Ref, Reference } from "@mikro-orm/core";
import { Entity, ManyToOne } from "@mikro-orm/decorators/legacy";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";
import { ApiKey } from "./api-key.entity.js";

const kind = "workspace_member";

/** Credential owned by a WorkspaceMember. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a workspace API key owned by a `WorkspaceMember` (typically a service account), with secret key material omitted.",
})
@Entity({ discriminatorValue: kind })
export class WorkspaceApiKey extends ApiKey {
  override readonly kind = kind;

  @ManyToOne(() => WorkspaceMember, {
    ref: true,
    hidden: true,
    index: true,
    deleteRule: "cascade",
  })
  @HideField()
  declare member: Ref<WorkspaceMember>;

  /** Operations allowed by this credential. */
  @Field(() => [WorkspaceApiKeyPermission], {
    description:
      "Scoped workspace permissions granted to this API key (an empty list inherits the owning member's allowed permissions).",
  })
  declare permissions: Opt<string[]>;

  /**
   * Identifier used internally by member-key authorization.
   * @returns Identifier of the member owning the credential.
   */
  @HideField()
  get memberId(): Opt<string> {
    const member = this.member;
    if (!member) {
      throw new Error("API key has no member owner");
    }
    return member.id;
  }

  /**
   * Workspace identifier used by member-key authorization conditions.
   * @returns Identifier of the owning member’s workspace.
   */
  @HideField()
  get workspaceId(): Opt<string> {
    const member = this.member;
    if (!member) {
      throw new Error("API key has no member owner");
    }
    return Reference.unwrapReference(member).workspace.id;
  }
}
