import { type Ref, ref, Reference } from "@mikro-orm/core";
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";
import type { ApiKeyData } from "../types/api-key-data.type.js";
import { ApiKeyObject } from "./api-key.object.js";

/** WorkspaceMember-key authorization view of a credential persisted as ApiKey. */
@ObjectType({
  isAbstract: true,
  description:
    "Public metadata for a workspace API key owned by a `WorkspaceMember` (typically a service account), with secret key material omitted.",
})
export class WorkspaceApiKey extends ApiKeyObject {
  #member!: Ref<WorkspaceMember>;

  /** @returns The member associated with the credential. */
  @HideField()
  get member(): Ref<WorkspaceMember> {
    return this.#member;
  }
  set member(value: Ref<WorkspaceMember> | WorkspaceMember | undefined) {
    if (value) {
      this.#member = ref(WorkspaceMember, value);
    }
  }

  constructor(data?: ApiKeyData & { member?: Ref<WorkspaceMember> }) {
    super(data);
    if (data?.member) {
      this.member = data.member;
    }
  }

  /**
   * Identifier used internally by member-key conditions.
   * @returns Value for the credential identity or authorization condition.
   */
  get memberId(): string {
    if (!this.member) {
      throw new Error("API key has no member owner");
    }
    return this.member.id;
  }
  /**
   * Workspace used internally by member-key conditions.
   * @returns Value for the credential identity or authorization condition.
   */
  get workspaceId(): string {
    if (!this.member) {
      throw new Error("API key has no member owner");
    }
    return Reference.unwrapReference(this.member).workspace.id;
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
