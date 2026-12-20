import { type Opt, type Ref, ref, Reference, t } from "@mikro-orm/core";
import { Check, Entity, Index, Property } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { quoteSqlIdentifier } from "../utils/quote-sql-identifier.util.js";
import { BaseApiKey } from "./base-api-key.entity.js";
import { SystemAccount } from "./system-account.entity.js";

/** Shared credential entity with a feature-specific abstract owner mapping. */
@Entity()
@Check<typeof ApiKey>({
  name: "api_key_revoked_by_check",
  expression: (columns) => {
    const actors = [
      columns.revokedByUser,
      columns.revokedByWorkspaceMember,
    ].flatMap((column) =>
      column ? [`${quoteSqlIdentifier(column)} is null`] : [],
    );
    const condition =
      actors.length === 1 ? actors[0] : `(${actors.join(" and ")})`;
    return `${quoteSqlIdentifier(columns.revokedAt)} is not null or ${condition}`;
  },
})
@Check<typeof ApiKey>({
  name: "api_key_last_modified_by_check",
  expression: (columns) => {
    const actors = [
      columns.lastModifiedByUser,
      columns.lastModifiedByWorkspaceMember,
    ].flatMap((column) =>
      column ? [`${quoteSqlIdentifier(column)} is null`] : [],
    );
    const condition =
      actors.length === 1 ? actors[0] : `(${actors.join(" and ")})`;
    return `${quoteSqlIdentifier(columns.lastModifiedAt)} is not null or ${condition}`;
  },
})
@Index({ properties: ["owner"] })
@Index({ properties: ["key"] })
@Index({ properties: ["prefix"] })
@Index({ properties: ["createdAt"] })
export class ApiKey extends BaseApiKey {
  /**
   * Polymorphic owner discriminator, maintained by the owner relation.
   * @returns Concrete kind of the polymorphic credential owner.
   */
  @Property({ type: t.string, persist: false })
  get ownerType(): Opt<"user" | "workspace_member" | "system_account"> {
    const owner = Reference.unwrapReference<
      User | WorkspaceMember | SystemAccount
    >(this.owner);
    return owner instanceof User
      ? "user"
      : owner instanceof WorkspaceMember
        ? "workspace_member"
        : "system_account";
  }

  /**
   * Owning user exposed by the user-key management API.
   * @returns Owning user reference, or undefined for other owner kinds.
   */
  get user(): Ref<User> | undefined {
    return this.ownerType === "user" ? (this.owner as Ref<User>) : undefined;
  }

  set user(user: Ref<User> | User | undefined) {
    if (user) {
      this.owner = ref(User, user);
    }
  }

  /**
   * Owning member exposed by the member-key management API.
   * @returns Owning member reference, or undefined for other owner kinds.
   */
  get member(): Ref<WorkspaceMember> | undefined {
    return this.ownerType === "workspace_member"
      ? (this.owner as Ref<WorkspaceMember>)
      : undefined;
  }

  set member(member: Ref<WorkspaceMember> | WorkspaceMember | undefined) {
    if (member) {
      this.owner = ref(WorkspaceMember, member);
    }
  }

  /**
   * Owning system identity, absent for user and member keys.
   * @returns Owning system-account reference, or undefined for other owner kinds.
   */
  get systemAccount(): Ref<SystemAccount> | undefined {
    return this.ownerType === "system_account"
      ? (this.owner as Ref<SystemAccount>)
      : undefined;
  }

  /**
   * Scope-appropriate creator reference (`User` or `WorkspaceMember`).
   * @returns Creator reference for this credential scope, or null.
   */
  get createdBy(): Ref<User> | Ref<WorkspaceMember> | null {
    return this.ownerType === "workspace_member"
      ? (this.createdByWorkspaceMember ?? null)
      : (this.createdByUser ?? null);
  }

  /**
   * Scope-appropriate modifier reference (`User` or `WorkspaceMember`).
   * @returns Latest modifier reference for this credential scope, or null.
   */
  get lastModifiedBy(): Ref<User> | Ref<WorkspaceMember> | null {
    return this.ownerType === "workspace_member"
      ? (this.lastModifiedByWorkspaceMember ?? null)
      : (this.lastModifiedByUser ?? null);
  }

  /**
   * Scope-appropriate revoker reference (`User` or `WorkspaceMember`).
   * @returns Revoker reference for this credential scope, or null.
   */
  get revokedBy(): Ref<User> | Ref<WorkspaceMember> | null {
    return this.ownerType === "workspace_member"
      ? (this.revokedByWorkspaceMember ?? null)
      : (this.revokedByUser ?? null);
  }

  /**
   * Identifier used internally by system-account key authorization.
   * @returns Identifier of the system account owning the credential.
   */
  get systemAccountId(): Opt<string> {
    const account = this.systemAccount;
    if (!account) {
      throw new Error("API key has no system-account owner");
    }
    return account.id;
  }

  /**
   * Identifier used internally by member-key authorization.
   * @returns Identifier of the member owning the credential.
   */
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
  get workspaceId(): Opt<string> {
    const member = this.member;
    if (!member) {
      throw new Error("API key has no member owner");
    }
    return Reference.unwrapReference(member).workspace.id;
  }

  /** API-key display name. */
  @Property({ type: t.string })
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  searchableName?: string | null;

  /** Starting characters retained for recognition in user interfaces. */
  @Property({ type: t.string, nullable: true })
  start?: string | null = null;

  /** Public prefix embedded in the plaintext key. */
  @Property({ type: t.string, nullable: true })
  prefix?: string | null = null;

  /** SHA-256 hash of the complete plaintext API key. */
  @Property({ type: t.text, unique: true })
  key!: string;

  /** Timestamp of the latest management change; unaffected by credential usage tracking. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  lastModifiedAt: Date | null = null;

  /** Permanent revocation timestamp; null means the key has not been revoked. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  revokedAt: Date | null = null;

  /** Operations that this API key may perform. */
  @Property({ type: t.array, defaultRaw: "'{}'" })
  permissions: Opt<string[]> = [];

  /** Last successful usage timestamp. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  lastUsedAt?: Date | null = null;

  /** Expiration timestamp; `null` means the key does not expire. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  expiresAt?: Date | null = null;
}
