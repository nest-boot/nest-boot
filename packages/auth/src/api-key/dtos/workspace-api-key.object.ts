import type { Ref } from "@mikro-orm/core";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";
import { ApiKeyObject } from "./api-key.object.js";

/** WorkspaceMember-key authorization view of a credential persisted as ApiKey. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a workspace API key owned by a `WorkspaceMember` (typically a service account), with secret key material omitted.",
})
export class WorkspaceApiKey extends ApiKeyObject {
  /**
   * Owner kind represented by this API view.
   * @returns Concrete kind of the polymorphic credential owner.
   */
  override get ownerType(): "workspace_member" {
    return "workspace_member";
  }

  /** Concrete owning identity for this public credential view. */
  @HideField()
  declare owner: Ref<WorkspaceMember>;

  /**
   * Reference to the owning member.
   * @returns Required owner reference for this credential kind.
   */
  override get member(): Ref<WorkspaceMember> {
    return this.owner;
  }
  override set member(
    owner: Ref<WorkspaceMember> | WorkspaceMember | undefined,
  ) {
    super.member = owner;
  }

  /**
   * Reference to the workspace member who created this credential.
   * @returns Creator member reference, or null.
   */
  get createdBy(): Ref<WorkspaceMember> | null {
    return this.createdByWorkspaceMember ?? null;
  }

  /**
   * Reference to the workspace member who last modified this credential.
   * @returns Modifier member reference, or null.
   */
  get lastModifiedBy(): Ref<WorkspaceMember> | null {
    return this.lastModifiedByWorkspaceMember ?? null;
  }

  /**
   * Reference to the workspace member who permanently revoked this credential.
   * @returns Revoker member reference, or null.
   */
  get revokedBy(): Ref<WorkspaceMember> | null {
    return this.revokedByWorkspaceMember ?? null;
  }

  /** Operations allowed by this credential. */
  @Field(() => [WorkspaceApiKeyPermission], {
    description:
      "Scoped workspace permissions granted to this API key (an empty list inherits the owning member's allowed permissions).",
  })
  declare permissions: string[];
}
