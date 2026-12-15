/* eslint-disable */
import { TypedDocumentNode as DocumentNode } from "@graphql-typed-document-node/core";
export type Maybe<T> = T | null;
export type InputMaybe<T> = T | null | undefined;
export type Exact<T extends { [key: string]: unknown }> = {
  [K in keyof T]: T[K];
};
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & {
  [SubKey in K]?: Maybe<T[SubKey]>;
};
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & {
  [SubKey in K]: Maybe<T[SubKey]>;
};
export type MakeEmpty<
  T extends { [key: string]: unknown },
  K extends keyof T,
> = { [_ in K]?: never };
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends " $fragmentName" | "__typename" ? T[P] : never;
    };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string };
  String: { input: string; output: string };
  Boolean: { input: boolean; output: boolean };
  Int: { input: number; output: number };
  Float: { input: number; output: number };
  /**
   * A filter for Account that accepts MongoDB query syntax.
   * Supported fields: created_at, provider_id
   */
  AccountFilter: { input: any; output: any };
  /**
   * A filter for AgentConversation that accepts MongoDB query syntax.
   * Supported fields: updated_at
   */
  AgentConversationFilter: { input: any; output: any };
  /**
   * A filter for AgentMessage that accepts MongoDB query syntax.
   * Supported fields: created_at
   */
  AgentMessageFilter: { input: any; output: any };
  /**
   * A filter for AgentSkill that accepts MongoDB query syntax.
   * Supported fields: name, title
   */
  AgentSkillFilter: { input: any; output: any };
  /**
   * A filter for Comment that accepts MongoDB query syntax.
   * Supported fields: body, created_by_id, created_at, updated_at
   */
  CommentFilter: { input: any; output: any };
  /**
   * A filter for CustomFieldDefinition that accepts MongoDB query syntax.
   * Supported fields: key, name, type, created_at, updated_at
   */
  CustomFieldDefinitionFilter: { input: any; output: any };
  /** A Gregorian calendar date in YYYY-MM-DD format, with no time or timezone. */
  Date: { input: string; output: string };
  /** A date-time string at UTC, such as 2019-12-03T09:54:33Z, compliant with the date-time format. */
  DateTime: { input: any; output: any };
  /**
   * A filter for Issue that accepts MongoDB query syntax.
   * Supported fields: number, title, priority, estimate, due_date, started_at, completed_at, canceled_at, status_id, status_type, assignee_id, project_id, parent_id, label_id, created_by_id, created_at, updated_at, last_modified_at, archived_at, trashed_at
   */
  IssueFilter: { input: any; output: any };
  /**
   * A filter for IssueLabel that accepts MongoDB query syntax.
   * Supported fields: name
   */
  IssueLabelFilter: { input: any; output: any };
  /**
   * A filter for IssueRelation that accepts MongoDB query syntax.
   * Supported fields: type, created_at, updated_at
   */
  IssueRelationFilter: { input: any; output: any };
  /** A filter for IssueStatus that accepts MongoDB query syntax. */
  IssueStatusFilter: { input: any; output: any };
  /** The `JSON` scalar type represents JSON values as specified by [ECMA-404](http://www.ecma-international.org/publications/files/ECMA-ST/ECMA-404.pdf). */
  JSON: { input: unknown; output: unknown };
  /** The `JSONObject` scalar type represents JSON objects as specified by [ECMA-404](http://www.ecma-international.org/publications/files/ECMA-ST/ECMA-404.pdf). */
  JSONObject: {
    input: Record<string, unknown>;
    output: Record<string, unknown>;
  };
  /**
   * A filter for Project that accepts MongoDB query syntax.
   * Supported fields: name, priority, status_id, status_type, label_id, created_at, updated_at, archived_at, trashed_at
   */
  ProjectFilter: { input: any; output: any };
  /**
   * A filter for ProjectLabel that accepts MongoDB query syntax.
   * Supported fields: name
   */
  ProjectLabelFilter: { input: any; output: any };
  /** A filter for ProjectStatus that accepts MongoDB query syntax. */
  ProjectStatusFilter: { input: any; output: any };
  /**
   * A filter for Session that accepts MongoDB query syntax.
   * Supported fields: created_at
   */
  SessionFilter: { input: any; output: any };
  /**
   * A filter for SystemAccount that accepts MongoDB query syntax.
   * Supported fields: name, enabled, created_at
   */
  SystemAccountFilter: { input: any; output: any };
  /**
   * A filter for SystemApiKey that accepts MongoDB query syntax.
   * Supported fields: name, prefix, created_by_id, last_modified_by_id, revoked_by_id, revoked_at, last_modified_at, last_used_at, created_at
   */
  SystemApiKeyFilter: { input: any; output: any };
  /**
   * A filter for UserApiKey that accepts MongoDB query syntax.
   * Supported fields: name, prefix, created_by_id, last_modified_by_id, revoked_by_id, revoked_at, last_modified_at, last_used_at, created_at
   */
  UserApiKeyFilter: { input: any; output: any };
  /**
   * A filter for User that accepts MongoDB query syntax.
   * Supported fields: name, email, created_at
   */
  UserFilter: { input: any; output: any };
  /**
   * A filter for WorkspaceApiKey that accepts MongoDB query syntax.
   * Supported fields: name, prefix, created_by_id, last_modified_by_id, revoked_by_id, revoked_at, last_modified_at, last_used_at, created_at
   */
  WorkspaceApiKeyFilter: { input: any; output: any };
  /** A filter for WorkspaceCustomView that accepts MongoDB query syntax. */
  WorkspaceCustomViewFilter: { input: any; output: any };
  /**
   * A filter for WorkspaceFile that accepts MongoDB query syntax.
   * Supported fields: filename, mime_type, created_at
   */
  WorkspaceFileFilter: { input: any; output: any };
  /**
   * A filter for Workspace that accepts MongoDB query syntax.
   * Supported fields: name, created_at
   */
  WorkspaceFilter: { input: any; output: any };
  /**
   * A filter for WorkspaceInvitation that accepts MongoDB query syntax.
   * Supported fields: email, status, created_at
   */
  WorkspaceInvitationFilter: { input: any; output: any };
  /**
   * A filter for WorkspaceMember that accepts MongoDB query syntax.
   * Supported fields: name, email, type, status, created_at
   */
  WorkspaceMemberFilter: { input: any; output: any };
};

/** Identifiers of the accepted invitation, created membership, and target workspace returned after accepting an invitation. */
export type AcceptWorkspaceInvitationPayload = {
  __typename?: "AcceptWorkspaceInvitationPayload";
  /** UUID of the accepted workspace invitation. */
  id: Scalars["ID"]["output"];
  /** UUID of the newly created `WorkspaceMember` record. */
  memberId: Scalars["ID"]["output"];
  /** UUID of the workspace that the caller joined. */
  workspaceId: Scalars["ID"]["output"];
};

/** An authentication credential or external identity provider account linked to a user. */
export type Account = {
  __typename?: "Account";
  /** Subject or account identifier issued by the authentication provider. */
  accountId: Scalars["ID"]["output"];
  /** When the linked account was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The linked account record's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** Identifier of the configured authentication provider (such as `credential` or `google`). */
  providerId: Scalars["ID"]["output"];
  /** OAuth or OpenID Connect scopes granted by the external provider. */
  scopes: Array<Scalars["String"]["output"]>;
  /** When the linked account was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of linked authentication accounts and pagination metadata. */
export type AccountConnection = {
  __typename?: "AccountConnection";
  /** A list of edges. */
  edges: Array<AccountEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one Account and a cursor during pagination. */
export type AccountEdge = {
  __typename?: "AccountEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of AccountEdge. */
  node: Account;
};

/** Ordering options for account connections. */
export type AccountOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order accounts by. */
  field: AccountOrderField;
};

/** Properties by which account connections can be ordered. */
export const AccountOrderField = {
  /** Order accounts by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order accounts by unique identifier. */
  ID: "ID",
} as const;

export type AccountOrderField =
  (typeof AccountOrderField)[keyof typeof AccountOrderField];
/** Identity type, contact details, and initial roles or permissions for directly adding a user or service account to the selected workspace. */
export type AddWorkspaceMemberInput = {
  /** Email address of an existing platform `User` account (required when `type` is `USER`). */
  email?: InputMaybe<Scalars["String"]["input"]>;
  /** Display name for the workspace member (required when `type` is `SERVICE_ACCOUNT`; defaults to the user's name for `USER`). */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Additional explicit workspace permissions to grant directly to the member. */
  permissions?: InputMaybe<Array<WorkspacePermission>>;
  /** Initial workspace roles to assign. Defaults to the configured default workspace role when omitted; service accounts may pass an empty list. */
  roles?: InputMaybe<Array<WorkspaceRole>>;
  /** Member principal type (`USER` or `SERVICE_ACCOUNT`). Defaults to `USER` when omitted. */
  type?: InputMaybe<WorkspaceMemberType>;
};

/** Payload returned after directly adding a member to a workspace. */
export type AddWorkspaceMemberPayload = {
  __typename?: "AddWorkspaceMemberPayload";
  /** UUID of the newly created workspace member. */
  id: Scalars["ID"]["output"];
};

/** A conversation thread between the current workspace member and the workspace AI assistant. */
export type AgentConversation = {
  __typename?: "AgentConversation";
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** Visible message turns in this conversation, ordered chronologically by `createdAt` ascending by default. */
  messages: AgentMessageConnection;
  /** Human-readable title summarizing the conversation. Null before a title has been generated or set. */
  title?: Maybe<Scalars["String"]["output"]>;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A conversation thread between the current workspace member and the workspace AI assistant. */
export type AgentConversationMessagesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["AgentMessageFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<AgentMessageOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of AI assistant conversations and pagination metadata. */
export type AgentConversationConnection = {
  __typename?: "AgentConversationConnection";
  /** A list of edges. */
  edges: Array<AgentConversationEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one AgentConversation and a cursor during pagination. */
export type AgentConversationEdge = {
  __typename?: "AgentConversationEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of AgentConversationEdge. */
  node: AgentConversation;
};

/** Ordering options for agent conversation connections. */
export type AgentConversationOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order agent conversations by. */
  field: AgentConversationOrderField;
};

/** Properties by which agent conversation connections can be ordered. */
export const AgentConversationOrderField = {
  /** Order agent conversations by unique identifier. */
  ID: "ID",
  /** Order agent conversations by `updated_at`. */
  UPDATED_AT: "UPDATED_AT",
} as const;

export type AgentConversationOrderField =
  (typeof AgentConversationOrderField)[keyof typeof AgentConversationOrderField];
/** A visible message turn recorded within an AI assistant conversation. */
export type AgentMessage = {
  __typename?: "AgentMessage";
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** Structured UI message parts (such as text, reasoning, and tool invocations) rendered for this message turn. */
  parts: Array<Scalars["JSONObject"]["output"]>;
  /** The speaker role for this message turn, such as `user` or `assistant`. */
  role: Scalars["String"]["output"];
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of AI assistant conversation messages and pagination metadata. */
export type AgentMessageConnection = {
  __typename?: "AgentMessageConnection";
  /** A list of edges. */
  edges: Array<AgentMessageEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one AgentMessage and a cursor during pagination. */
export type AgentMessageEdge = {
  __typename?: "AgentMessageEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of AgentMessageEdge. */
  node: AgentMessage;
};

/** Ordering options for agent message connections. */
export type AgentMessageOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order agent messages by. */
  field: AgentMessageOrderField;
};

/** Properties by which agent message connections can be ordered. */
export const AgentMessageOrderField = {
  /** Order agent messages by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order agent messages by unique identifier. */
  ID: "ID",
} as const;

export type AgentMessageOrderField =
  (typeof AgentMessageOrderField)[keyof typeof AgentMessageOrderField];
/** A reusable set of Markdown instructions that teaches the workspace AI assistant domain-specific workflows. Skills can be personal to a workspace member or shared across the entire workspace. */
export type AgentSkill = {
  __typename?: "AgentSkill";
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
  createdBy?: Maybe<WorkspaceMember>;
  /** Concise summary describing what the skill does and when the AI assistant should activate it. */
  description: Scalars["String"]["output"];
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** Full Markdown instructions followed by the AI assistant when the skill is loaded. */
  instructions: Scalars["String"]["output"];
  /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** The workspace member who owns this personal skill. Null when the skill is shared across the entire workspace. */
  member?: Maybe<WorkspaceMember>;
  /** Kebab-case identifier slug for the skill (such as `triage-bugs`), unique within its personal or workspace-shared scope. */
  name: Scalars["String"]["output"];
  /** Human-readable display title of the skill. */
  title: Scalars["String"]["output"];
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of AI assistant skills and pagination metadata. */
export type AgentSkillConnection = {
  __typename?: "AgentSkillConnection";
  /** A list of edges. */
  edges: Array<AgentSkillEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one AgentSkill and a cursor during pagination. */
export type AgentSkillEdge = {
  __typename?: "AgentSkillEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of AgentSkillEdge. */
  node: AgentSkill;
};

/** Ordering options for agent skill connections. */
export type AgentSkillOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order agent skills by. */
  field: AgentSkillOrderField;
};

/** Properties by which agent skill connections can be ordered. */
export const AgentSkillOrderField = {
  /** Order agent skills by unique identifier. */
  ID: "ID",
  /** Order agent skills by `name`. */
  NAME: "NAME",
  /** Order agent skills by `title`. */
  TITLE: "TITLE",
} as const;

export type AgentSkillOrderField =
  (typeof AgentSkillOrderField)[keyof typeof AgentSkillOrderField];
/** A serialized CASL authorization rule describing actions and subjects permitted or denied for the current caller. */
export type AuthAbilityRuleType = {
  __typename?: "AuthAbilityRuleType";
  /** Action names matched by this rule (such as `read`, `create`, `update`, `delete`, or `manage`). */
  actions: Array<Scalars["String"]["output"]>;
  /** MongoDB-style attribute conditions narrowing which subject instances match this rule, or null when unconditional. */
  conditions?: Maybe<Scalars["JSONObject"]["output"]>;
  /** Specific subject field names restricted by this rule, or null when the rule applies to all fields. */
  fields?: Maybe<Array<Scalars["String"]["output"]>>;
  /** Whether this rule denies access (`true` for `cannot`) rather than granting it (`false` for `can`). */
  inverted: Scalars["Boolean"]["output"];
  /** Optional human-readable explanation when an inverted rule denies an action, or null if none is set. */
  reason?: Maybe<Scalars["String"]["output"]>;
  /** Domain subject names matched by this rule (such as `Issue`, `Project`, `Workspace`, or `all`). */
  subjects: Array<Scalars["String"]["output"]>;
};

/** The new email address and optional verification redirect URL for changing the current user's email. */
export type AuthChangeEmailInput = {
  /** Optional client URL to redirect to after email-change verification succeeds. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement email address for the current user account. */
  newEmail: Scalars["String"]["input"];
};

/** Current and replacement credentials for changing the signed-in user's password. */
export type AuthChangePasswordInput = {
  /** Current password verifying the signed-in user. */
  currentPassword: Scalars["String"]["input"];
  /** New password meeting the active `passwordPolicy` length requirements. */
  newPassword: Scalars["String"]["input"];
  /** When true, revokes all other active sessions belonging to the current user. */
  revokeOtherSessions?: InputMaybe<Scalars["Boolean"]["input"]>;
};

/** Result returned after changing the current user's password. */
export type AuthChangePasswordResultType = {
  __typename?: "AuthChangePasswordResultType";
  /** Replacement session token issued when `revokeOtherSessions` is enabled, or null otherwise. */
  token?: Maybe<Scalars["String"]["output"]>;
};

/** Optional verification credentials and callback URL for deleting the current user account. */
export type AuthDeleteUserInput = {
  /** Optional client URL to redirect to after email deletion verification completes. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Current account password when re-authentication is required to confirm deletion. */
  password?: InputMaybe<Scalars["String"]["input"]>;
  /** One-time verification token confirming a pending account deletion request. */
  token?: InputMaybe<Scalars["String"]["input"]>;
};

/** Outcome of a self-service request to delete the current user account. */
export type AuthDeleteUserResultType = {
  __typename?: "AuthDeleteUserResultType";
  /** Human-readable status message describing whether deletion completed or awaits verification. */
  message: Scalars["String"]["output"];
  /** Whether the account deletion request succeeded. */
  success: Scalars["Boolean"]["output"];
};

/** Provider identifier, callback URLs, and optional OAuth parameters for linking a social or OpenID Connect account to the current user. */
export type AuthLinkSocialAccountInput = {
  /** Optional client URL to redirect to after the provider callback succeeds. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional client URL to redirect to if the provider callback fails. */
  errorCallbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional `login_hint` (such as an email address) forwarded to the identity provider. */
  loginHint?: InputMaybe<Scalars["String"]["input"]>;
  /** Identifier of the configured social or OpenID Connect provider (from `socialProviders`). */
  provider: Scalars["String"]["input"];
  /** Additional OAuth scopes to request from the provider. */
  scopes?: InputMaybe<Array<Scalars["String"]["input"]>>;
};

/** Authorization redirect target returned when linking an external social or OpenID Connect provider to the current user. */
export type AuthLinkSocialAccountResultType = {
  __typename?: "AuthLinkSocialAccountResultType";
  /** Whether the client should redirect the user to `url`. */
  redirect: Scalars["Boolean"]["output"];
  /** External identity provider authorization URL to initiate the linking handshake. */
  url: Scalars["String"]["output"];
};

/** Email address and optional redirect destination for requesting a password reset link. */
export type AuthRequestPasswordResetInput = {
  /** Email address of the account requesting a password reset. */
  email: Scalars["String"]["input"];
  /** Optional client URL to which the password-reset link should direct the user. */
  redirectTo?: InputMaybe<Scalars["String"]["input"]>;
};

/** Enumeration-safe result returned after requesting a password reset email. */
export type AuthRequestPasswordResetResultType = {
  __typename?: "AuthRequestPasswordResetResultType";
  /** Generic status message that does not disclose whether the email address is registered. */
  message: Scalars["String"]["output"];
  /** Whether the password reset request was accepted for processing. */
  status: Scalars["Boolean"]["output"];
};

/** One-time reset token and replacement password for completing a password reset. */
export type AuthResetPasswordInput = {
  /** New password meeting the active `passwordPolicy` length requirements. */
  newPassword: Scalars["String"]["input"];
  /** One-time token delivered by the password-reset email. */
  token: Scalars["String"]["input"];
};

/** Target email address and optional callback URL for sending an email verification message. */
export type AuthSendVerificationEmailInput = {
  /** Optional client URL to redirect to after the verification link is clicked. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Email address of the user account to verify. */
  email: Scalars["String"]["input"];
};

/** Email address, password, and session persistence options for credential sign-in. */
export type AuthSignInInput = {
  /** Optional client URL returned in the sign-in result or email verification flow. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Email address of the user account. */
  email: Scalars["String"]["input"];
  /** Plaintext password for credential authentication. */
  password: Scalars["String"]["input"];
  /** Whether the session cookie should persist across browser restarts (`true` by default). */
  rememberMe?: InputMaybe<Scalars["Boolean"]["input"]>;
};

/** Authenticated user, session token, and redirect metadata returned after email/password sign-in. */
export type AuthSignInResultType = {
  __typename?: "AuthSignInResultType";
  /** Whether the client should navigate to `url`. */
  redirect: Scalars["Boolean"]["output"];
  /** Opaque session token issued for the authenticated session. */
  token: Scalars["String"]["output"];
  /** Post-authentication redirect URL when `redirect` is true, or null otherwise. */
  url?: Maybe<Scalars["String"]["output"]>;
  /** The authenticated user account. */
  user: User;
};

/** Provider identifier, callback URLs, and optional OAuth parameters for starting a social or OpenID Connect sign-in flow. */
export type AuthSignInSocialInput = {
  /** Optional client URL to redirect to after existing-user authentication succeeds. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional client URL to redirect to if the provider callback fails. */
  errorCallbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional `login_hint` (such as an email address) forwarded to the identity provider. */
  loginHint?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional client URL to redirect to when the provider callback creates a brand-new user account. */
  newUserCallbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Identifier of the configured social or OpenID Connect provider (from `socialProviders`). */
  provider: Scalars["String"]["input"];
  /** Whether this social sign-in flow is permitted to provision a new user account if none exists yet. */
  requestSignUp?: InputMaybe<Scalars["Boolean"]["input"]>;
  /** Additional OAuth scopes to request from the provider. */
  scopes?: InputMaybe<Array<Scalars["String"]["input"]>>;
};

/** Authorization redirect URL or direct session result returned when initiating social or OpenID Connect sign-in. */
export type AuthSignInSocialResultType = {
  __typename?: "AuthSignInSocialResultType";
  /** Whether the client should navigate the browser to `url` to complete OAuth authorization. */
  redirect: Scalars["Boolean"]["output"];
  /** Session token issued immediately by direct token flows, or null when browser redirect is required. */
  token?: Maybe<Scalars["String"]["output"]>;
  /** External identity provider authorization URL for redirect-based OAuth flows, or null for direct token exchange. */
  url?: Maybe<Scalars["String"]["output"]>;
  /** Authenticated user returned by direct token flows, or null when browser redirect is required. */
  user?: Maybe<User>;
};

/** Profile details, credentials, and session options for registering a new user account. */
export type AuthSignUpInput = {
  /** Optional client URL to redirect to after email verification completes. */
  callbackURL?: InputMaybe<Scalars["String"]["input"]>;
  /** Unique primary email address for the new user account. */
  email: Scalars["String"]["input"];
  /** Optional avatar image URL for the new user profile. */
  image?: InputMaybe<Scalars["String"]["input"]>;
  /** Display name for the new user account. */
  name: Scalars["String"]["input"];
  /** Initial password meeting the active `passwordPolicy` length requirements. */
  password: Scalars["String"]["input"];
  /** Whether an automatically created session cookie should persist across browser restarts. */
  rememberMe?: InputMaybe<Scalars["Boolean"]["input"]>;
};

/** An external social or OpenID Connect authentication provider enabled on this server. */
export type AuthSocialProviderType = {
  __typename?: "AuthSocialProviderType";
  /** Stable provider identifier passed as `provider` to `signInSocial` or `linkCurrentUserAccount`. */
  id: Scalars["ID"]["output"];
  /** Human-readable display name of the identity provider. */
  name: Scalars["String"]["output"];
};

/** Profile fields to update on the current authenticated user. Omit a field to keep its current value. */
export type AuthUpdateUserInput = {
  /** Replacement avatar image URL, or null to remove the avatar. */
  image?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement ISO 639-1 language code for this user. */
  language?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement display name for the current user. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement IANA time zone for this user. */
  timezone?: InputMaybe<Scalars["String"]["input"]>;
};

/** Optional reason and expiration lifetime for banning a platform user account. */
export type BanUserInput = {
  /** Optional ban duration in positive whole seconds. Omit for a permanent ban. */
  expiresIn?: InputMaybe<Scalars["Int"]["input"]>;
  /** Optional administrative reason recorded for the ban. */
  reason?: InputMaybe<Scalars["String"]["input"]>;
};

/** Payload returned after banning a platform user account. */
export type BanUserPayload = {
  __typename?: "BanUserPayload";
  /** UUID of the banned user account. */
  id: Scalars["ID"]["output"];
};

/** Payload returned after canceling a pending workspace invitation. */
export type CancelWorkspaceInvitationPayload = {
  __typename?: "CancelWorkspaceInvitationPayload";
  /** UUID of the canceled workspace invitation. */
  id: Scalars["ID"]["output"];
};

/** A Markdown discussion message posted on an issue in a workspace. */
export type Comment = HasWorkspaceFileReferences & {
  __typename?: "Comment";
  /** The comment’s message body in Markdown, with embedded workspace file URLs signed on read. */
  body: Scalars["String"]["output"];
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
  createdBy?: Maybe<WorkspaceMember>;
  /** Managed workspace files actively referenced by this resource. */
  files: WorkspaceFileConnection;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** The issue that this comment belongs to. */
  issue: Issue;
  /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A Markdown discussion message posted on an issue in a workspace. */
export type CommentFilesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFileFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceFileOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of comments and pagination metadata. */
export type CommentConnection = {
  __typename?: "CommentConnection";
  /** A list of edges. */
  edges: Array<CommentEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one Comment and a cursor during pagination. */
export type CommentEdge = {
  __typename?: "CommentEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of CommentEdge. */
  node: Comment;
};

/** Ordering options for comment connections. */
export type CommentOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order comments by. */
  field: CommentOrderField;
};

/** Properties by which comment connections can be ordered. */
export const CommentOrderField = {
  /** Order comments by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order comments by unique identifier. */
  ID: "ID",
  /** Order comments by `updated_at`. */
  UPDATED_AT: "UPDATED_AT",
} as const;

export type CommentOrderField =
  (typeof CommentOrderField)[keyof typeof CommentOrderField];
/** A bounded count of records matching a query, along with whether the count is exact or a lower bound. */
export type Count = {
  __typename?: "Count";
  /** Number of matching records counted up to the query bound. */
  count: Scalars["Int"]["output"];
  /** Whether `count` is the exact total (`EXACT`) or a bounded lower limit (`AT_LEAST`). */
  precision: CountPrecision;
};

/** Indicates whether a returned record count is exact or a bounded lower estimate. */
export const CountPrecision = {
  /** The returned `count` is a bounded lower limit; at least this many matching records exist. */
  AT_LEAST: "AT_LEAST",
  /** The returned `count` equals the exact total number of matching records. */
  EXACT: "EXACT",
} as const;

export type CountPrecision =
  (typeof CountPrecision)[keyof typeof CountPrecision];
/** The slug, metadata, instructions, and visibility scope for creating a new AI assistant skill. */
export type CreateAgentSkillInput = {
  /** Concise summary describing what the skill does and when the AI assistant should use it. */
  description: Scalars["String"]["input"];
  /** Non-empty Markdown instructions for the AI assistant, up to 20,000 characters. */
  instructions: Scalars["String"]["input"];
  /** Kebab-case identifier slug matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique within its personal or workspace-shared scope. */
  name: Scalars["String"]["input"];
  /** Whether to share the skill across the entire workspace (`true`, requires workspace update permission) instead of keeping it personal to the current member (`false`, default). */
  shared?: Scalars["Boolean"]["input"];
  /** Human-readable display title of the skill, trimmed and between 1 and 240 characters. */
  title: Scalars["String"]["input"];
};

/** The target issue and Markdown message body for creating a new comment. */
export type CreateCommentInput = {
  /** The comment message in Markdown, non-empty and up to 100,000 characters. */
  body: Scalars["String"]["input"];
  /** The UUID of the active issue to post the comment on. */
  issueId: Scalars["ID"]["input"];
};

/** The target resource type, key, data type, validation rules, and role permissions for creating a new workspace custom field definition. */
export type CreateCustomFieldDefinitionInput = {
  /** Optional help text explaining the custom field's purpose and expected input. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** Machine-readable snake_case field key matching `^[a-z][a-z0-9_]{0,63}$`, unique per workspace and `ownerType`. */
  key: Scalars["String"]["input"];
  /** Human-readable display name for the custom field. */
  name: Scalars["String"]["input"];
  /** The domain resource type that will own values for this custom field definition. Cannot be changed after creation. */
  ownerType: CustomFieldOwnerType;
  /** Optional lexicographical sort key controlling display order among custom fields of the same `ownerType`. */
  position?: InputMaybe<Scalars["String"]["input"]>;
  /** Workspace roles allowed to read this custom field, or null to allow all workspace roles. */
  readRoles?: InputMaybe<Array<WorkspaceRole>>;
  /** Immutable data type for values stored on this custom field. */
  type: CustomFieldType;
  /** Optional JSON object of type-specific validation rules (such as `required`, `min`, `max`, `regex`, or `choices`). */
  validations?: InputMaybe<Scalars["JSONObject"]["input"]>;
  /** Workspace roles allowed to write this custom field (must be a subset of `readRoles`), or null to allow all workspace roles. */
  writeRoles?: InputMaybe<Array<WorkspaceRole>>;
};

/** The details for creating a new issue in the current workspace. */
export type CreateIssueInput = {
  /** The UUID of an active user workspace member assigned to the issue, or null if unassigned. */
  assigneeId?: InputMaybe<Scalars["ID"]["input"]>;
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: InputMaybe<Array<CustomFieldValueInput>>;
  /** The issue description in Markdown, up to 100,000 characters. Pass null to clear the description. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The issue due date in YYYY-MM-DD format. Pass null to clear it. */
  dueDate?: InputMaybe<Scalars["Date"]["input"]>;
  /** Estimated effort in positive integer points from 1 to 100, or null to leave unestimated. */
  estimate?: InputMaybe<Scalars["Int"]["input"]>;
  /** The UUID of an active parent issue in the workspace to make this a sub-issue, or null for a top-level issue. */
  parentId?: InputMaybe<Scalars["ID"]["input"]>;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: InputMaybe<Scalars["Int"]["input"]>;
  /** The UUID of an active project in the workspace to associate the issue with, or null for no project. */
  projectId?: InputMaybe<Scalars["ID"]["input"]>;
  /** The UUID of the issue status for the issue. */
  statusId: Scalars["ID"]["input"];
  /** The issue title, trimmed and between 1 and 240 characters. */
  title: Scalars["String"]["input"];
};

/** The relationship to establish between two distinct active issues in the workspace. Creating a `DUPLICATE` relation also transitions the source issue into a duplicate or canceled issue status. */
export type CreateIssueRelationInput = {
  /** UUID of the source issue. For `BLOCKS`, this issue blocks `relatedIssueId`; for `DUPLICATE`, this is the duplicate issue. */
  issueId: Scalars["ID"]["input"];
  /** UUID of the target issue. Must differ from `issueId`. For `BLOCKS`, this issue is blocked by `issueId`; for `DUPLICATE`, this is the canonical original issue. */
  relatedIssueId: Scalars["ID"]["input"];
  /** How `issueId` relates to `relatedIssueId`: `BLOCKS`, `DUPLICATE`, or `RELATED`. */
  type: IssueRelationType;
};

/** The name, color, and immutable category for creating a new issue status in the workspace (up to 50 statuses per workspace). */
export type CreateIssueStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional description of when to use this issue status, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The human-readable name of the issue status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name: Scalars["String"]["input"];
  /** The lifecycle category for the new issue status. Cannot be changed after creation. */
  type: IssueStatusType;
};

/** The details for creating a new workspace issue label. */
export type CreateLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color: Scalars["String"]["input"];
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name: Scalars["String"]["input"];
};

/** The details for creating a new project in the current workspace. */
export type CreateProjectInput = {
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: InputMaybe<Array<CustomFieldValueInput>>;
  /** Optional summary of the project, trimmed and up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The project name, trimmed and between 1 and 120 characters. */
  name: Scalars["String"]["input"];
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: InputMaybe<Scalars["Int"]["input"]>;
  /** The planned start date in YYYY-MM-DD format. Pass null to clear it. */
  startDate?: InputMaybe<Scalars["Date"]["input"]>;
  /** UUID of an active project status in this workspace. On creation, omission uses the first active backlog status. */
  statusId?: InputMaybe<Scalars["ID"]["input"]>;
  /** The target completion date in YYYY-MM-DD format. Pass null to clear it. */
  targetDate?: InputMaybe<Scalars["Date"]["input"]>;
};

/** The details for creating a new workspace project label. */
export type CreateProjectLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color: Scalars["String"]["input"];
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name: Scalars["String"]["input"];
};

/** The name, color, and immutable category for creating a new project status in the workspace (up to 50 statuses per workspace). */
export type CreateProjectStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional description of when to use this project status, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** Whether projects may remain in this status without a planned end. Defaults to false on creation. */
  indefinite?: InputMaybe<Scalars["Boolean"]["input"]>;
  /** The human-readable name of the project status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name: Scalars["String"]["input"];
  /** The lifecycle category for the new project status. Cannot be changed after creation. */
  type: ProjectStatusType;
};

/** Display name and platform permission ceiling for creating a non-interactive system account. */
export type CreateSystemAccountInput = {
  /** Human-readable name identifying the integration or system account. */
  name: Scalars["String"]["input"];
  /** Explicit platform permissions granted to this system account, capping the permissions its API keys may exercise. Defaults to empty when omitted. */
  permissions?: InputMaybe<Array<SystemAccountPermission>>;
};

/** Metadata, optional expiration, prefix, and platform permissions for issuing a new system-account API key. */
export type CreateSystemApiKeyInput = {
  /** Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration. */
  expiresAt?: InputMaybe<Scalars["DateTime"]["input"]>;
  /** Human-readable display name for the API key. */
  name: Scalars["String"]["input"];
  /** Explicit platform permissions granted to this API key, bounded by the owning system account. Uses configured default permissions when omitted; null or empty grants no operations. */
  permissions?: InputMaybe<Array<SystemApiKeyPermission>>;
  /** Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `sys_` unless configured otherwise. */
  prefix?: InputMaybe<Scalars["String"]["input"]>;
  /** UUID of an existing `SystemAccount` to own the key. Omit or pass null to create a new system account atomically. */
  systemAccountId?: InputMaybe<Scalars["ID"]["input"]>;
};

/** Created system-account API key metadata and its one-time plaintext credential token. */
export type CreateSystemApiKeyResult = {
  __typename?: "CreateSystemApiKeyResult";
  /** Full plaintext API key secret returned only once at creation time; store it securely. */
  apiKey: Scalars["String"]["output"];
  /** Public metadata record for the newly created system API key. */
  entity: SystemApiKey;
};

/** Metadata, optional expiration, prefix, and scoped permissions for issuing a new personal API key. */
export type CreateUserApiKeyInput = {
  /** Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration. */
  expiresAt?: InputMaybe<Scalars["DateTime"]["input"]>;
  /** Human-readable display name for the API key. */
  name: Scalars["String"]["input"];
  /** Scoped permissions allowed for this API key. Uses configured default permissions when omitted; pass null or an empty list to inherit all allowed permissions of the owning user. */
  permissions?: InputMaybe<Array<UserApiKeyPermission>>;
  /** Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `user_` unless configured otherwise. */
  prefix?: InputMaybe<Scalars["String"]["input"]>;
};

/** Created personal API key metadata and its one-time plaintext credential token. */
export type CreateUserApiKeyResult = {
  __typename?: "CreateUserApiKeyResult";
  /** Full plaintext API key secret returned only once at creation time; store it securely. */
  apiKey: Scalars["String"]["output"];
  /** Public metadata record for the newly created user API key. */
  entity: UserApiKey;
};

/** Profile details, initial password, and optional platform roles and permissions for administratively creating a user. */
export type CreateUserInput = {
  /** Unique primary email address for the new user. */
  email: Scalars["String"]["input"];
  /** Display name for the new user. */
  name: Scalars["String"]["input"];
  /** Initial credential password meeting the active `passwordPolicy` limits. */
  password: Scalars["String"]["input"];
  /** Additional explicit platform permissions granted directly to the user. */
  permissions?: InputMaybe<Array<UserPermission>>;
  /** Initial platform roles to assign to the user. Defaults to the configured default user role when omitted. */
  roles?: InputMaybe<Array<UserRole>>;
};

/** Payload returned after administratively creating a platform user account. */
export type CreateUserPayload = {
  __typename?: "CreateUserPayload";
  /** UUID of the newly created user account. */
  id: Scalars["ID"]["output"];
};

/** Owning member, metadata, optional expiration, prefix, and scoped permissions for issuing a new workspace API key. */
export type CreateWorkspaceApiKeyInput = {
  /** Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration. */
  expiresAt?: InputMaybe<Scalars["DateTime"]["input"]>;
  /** UUID of an existing `WorkspaceMember` to own the key. Omit or pass null to create a `SERVICE_ACCOUNT` member atomically. */
  memberId?: InputMaybe<Scalars["ID"]["input"]>;
  /** Human-readable display name for the API key. */
  name: Scalars["String"]["input"];
  /** Scoped workspace permissions allowed for this API key. Uses configured default permissions when omitted; pass null or an empty list to inherit all allowed permissions of the owning member. */
  permissions?: InputMaybe<Array<WorkspaceApiKeyPermission>>;
  /** Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `ws_` unless configured otherwise. */
  prefix?: InputMaybe<Scalars["String"]["input"]>;
};

/** Created workspace API key metadata and its one-time plaintext credential token. */
export type CreateWorkspaceApiKeyResult = {
  __typename?: "CreateWorkspaceApiKeyResult";
  /** Full plaintext API key secret returned only once at creation time; store it securely. */
  apiKey: Scalars["String"]["output"];
  /** Public metadata record for the newly created workspace API key. */
  entity: WorkspaceApiKey;
};

/** Configuration of a new workspace view. */
export type CreateWorkspaceCustomViewInput = {
  /** List configuration saved by the view. */
  definition: CustomViewDefinitionInput;
  /** Display name of the view. */
  name: Scalars["String"]["input"];
  /** List resource to which this configuration applies. */
  resourceType: WorkspaceCustomViewResourceType;
  /** Share the view with authorized members of this workspace. */
  shared?: InputMaybe<Scalars["Boolean"]["input"]>;
};

/** Source URL and optional metadata for importing a file owned by the current workspace. */
export type CreateWorkspaceFileInput = {
  /** Optional accessibility alternative text up to 1,000 characters. Pass null to clear. */
  alt?: InputMaybe<Scalars["String"]["input"]>;
  /** Display file name including extension. Defaults to the name from `originalSource` on creation, or keeps the current name when omitted on update. */
  filename?: InputMaybe<Scalars["String"]["input"]>;
  /** HTTP or HTTPS source URL to import into permanent file storage (typically `TemporaryFileUpload.resourceUrl`). */
  originalSource: Scalars["String"]["input"];
};

/** Display name and optional URL slug for creating a new workspace. */
export type CreateWorkspaceInput = {
  /** ISO 639-1 language code for the new workspace. Defaults to en. */
  language?: InputMaybe<Scalars["String"]["input"]>;
  /** Human-readable display name for the new workspace. */
  name: Scalars["String"]["input"];
  /** Optional unique URL-safe workspace slug. Generated automatically when omitted. */
  slug?: InputMaybe<Scalars["String"]["input"]>;
  /** IANA time zone for the new workspace. Defaults to UTC. */
  timezone?: InputMaybe<Scalars["String"]["input"]>;
};

/** Recipient email, initial roles, and optional expiration lifetime for inviting someone to join the selected workspace. */
export type CreateWorkspaceInvitationInput = {
  /** Email address authorized to accept the invitation. */
  email: Scalars["String"]["input"];
  /** Invitation validity duration in positive whole seconds. Defaults to 48 hours (172,800 seconds) when omitted. */
  expiresIn?: InputMaybe<Scalars["Int"]["input"]>;
  /** Non-empty list of workspace roles granted to the invitee upon accepting. */
  roles: Array<WorkspaceRole>;
};

/** Payload returned after creating a new workspace invitation. */
export type CreateWorkspaceInvitationPayload = {
  __typename?: "CreateWorkspaceInvitationPayload";
  /** UUID of the newly created workspace invitation. */
  id: Scalars["ID"]["output"];
};

/** Payload returned after creating a new workspace. */
export type CreateWorkspacePayload = {
  __typename?: "CreateWorkspacePayload";
  /** UUID of the newly created workspace. */
  id: Scalars["ID"]["output"];
};

/** A resolved custom field value on a domain resource paired with its workspace definition. */
export type CustomField = {
  __typename?: "CustomField";
  /** The custom field definition metadata for this field. */
  definition: CustomFieldDefinition;
  /** UUID of the `CustomFieldDefinition` governing this field. */
  definitionId: Scalars["ID"]["output"];
  /** Decoded JSON representation of the stored custom field value, or null when no value is set on the resource. */
  jsonValue?: Maybe<Scalars["JSON"]["output"]>;
  /** Machine-readable key of the custom field definition. */
  key: Scalars["String"]["output"];
  /** Data type of the custom field definition. */
  type: CustomFieldType;
};

/** A workspace-scoped schema definition for a dynamic custom field attached to a domain resource type. */
export type CustomFieldDefinition = {
  __typename?: "CustomFieldDefinition";
  /** When the custom field definition was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Optional help text explaining the purpose and expected values of the custom field. Null if unset. */
  description?: Maybe<Scalars["String"]["output"]>;
  /** The custom field definition's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** Machine-readable snake_case field key (`^[a-z][a-z0-9_]{0,63}$`), unique per workspace and `ownerType`. */
  key: Scalars["String"]["output"];
  /** Human-readable display label for the custom field. */
  name: Scalars["String"]["output"];
  /** The domain resource type that owns values for this custom field definition. */
  ownerType: CustomFieldOwnerType;
  /** Lexicographical sort key controlling display order among custom field definitions for the same `ownerType`, or null if unordered. */
  position?: Maybe<Scalars["String"]["output"]>;
  /** Workspace roles permitted to read values of this custom field, or null when readable by all workspace roles. */
  readRoles?: Maybe<Array<WorkspaceRole>>;
  /** Immutable data type of values stored for this custom field. */
  type: CustomFieldType;
  /** When the custom field definition was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** Type-specific validation constraints (such as `required`, `min`, `max`, `regex`, or `choices`) enforced when values are written. */
  validations: Scalars["JSONObject"]["output"];
  /** Workspace roles permitted to modify values of this custom field (must be a subset of `readRoles`), or null when writable by all workspace roles. */
  writeRoles?: Maybe<Array<WorkspaceRole>>;
};

/** A paginated connection of workspace custom field definitions and pagination metadata. */
export type CustomFieldDefinitionConnection = {
  __typename?: "CustomFieldDefinitionConnection";
  /** A list of edges. */
  edges: Array<CustomFieldDefinitionEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one CustomFieldDefinition and a cursor during pagination. */
export type CustomFieldDefinitionEdge = {
  __typename?: "CustomFieldDefinitionEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of CustomFieldDefinitionEdge. */
  node: CustomFieldDefinition;
};

/** Ordering options for custom field definition connections. */
export type CustomFieldDefinitionOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order custom field definitions by. */
  field: CustomFieldDefinitionOrderField;
};

/** Properties by which custom field definition connections can be ordered. */
export const CustomFieldDefinitionOrderField = {
  /** Order custom field definitions by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order custom field definitions by unique identifier. */
  ID: "ID",
  /** Order custom field definitions by `key`. */
  KEY: "KEY",
  /** Order custom field definitions by `name`. */
  NAME: "NAME",
  /** Order custom field definitions by `position`. */
  POSITION: "POSITION",
  /** Order custom field definitions by `updated_at`. */
  UPDATED_AT: "UPDATED_AT",
} as const;

export type CustomFieldDefinitionOrderField =
  (typeof CustomFieldDefinitionOrderField)[keyof typeof CustomFieldDefinitionOrderField];
/** Domain resource types in this application that support workspace custom field definitions. */
export const CustomFieldOwnerType = {
  /** Custom fields attached to `Issue` resources. */
  ISSUE: "ISSUE",
  /** Custom fields attached to `Project` resources. */
  PROJECT: "PROJECT",
} as const;

export type CustomFieldOwnerType =
  (typeof CustomFieldOwnerType)[keyof typeof CustomFieldOwnerType];
/** Data type and validation shape of a workspace custom field definition. */
export const CustomFieldType = {
  /** True or false boolean flag. */
  BOOLEAN: "BOOLEAN",
  /** Calendar date string in ISO `YYYY-MM-DD` format. */
  DATE: "DATE",
  /** ISO-8601 UTC date-time timestamp. */
  DATETIME: "DATETIME",
  /** Ordered list of ISO-8601 UTC date-time timestamps. */
  DATETIME_LIST: "DATETIME_LIST",
  /** Ordered list of calendar date strings in ISO `YYYY-MM-DD` format. */
  DATE_LIST: "DATE_LIST",
  /** Decimal numeric value. */
  DECIMAL: "DECIMAL",
  /** Ordered list of decimal numeric values. */
  DECIMAL_LIST: "DECIMAL_LIST",
  /** 64-bit safe whole-number integer value. */
  INTEGER: "INTEGER",
  /** Ordered list of whole-number integer values. */
  INTEGER_LIST: "INTEGER_LIST",
  /** Arbitrary valid JSON value. */
  JSON: "JSON",
  /** Structured monetary amount with a currency code and numeric amount. */
  MONEY: "MONEY",
  /** Single-line plain text value. */
  TEXT: "TEXT",
  /** Multi-line text value. */
  TEXTAREA: "TEXTAREA",
  /** Ordered list of single-line plain text values. */
  TEXT_LIST: "TEXT_LIST",
  /** Validated HTTP or HTTPS URL string. */
  URL: "URL",
  /** Ordered list of validated HTTP or HTTPS URL strings. */
  URL_LIST: "URL_LIST",
} as const;

export type CustomFieldType =
  (typeof CustomFieldType)[keyof typeof CustomFieldType];
/** A single custom field value assignment identified by `definitionId` or `key`. */
export type CustomFieldValueInput = {
  /** UUID of the target `CustomFieldDefinition`. Provide either `definitionId` or `key`. */
  definitionId?: InputMaybe<Scalars["ID"]["input"]>;
  /** Machine-readable `key` of the target `CustomFieldDefinition`. Provide either `key` or `definitionId`. */
  key?: InputMaybe<Scalars["String"]["input"]>;
  /** Serialized JSON or scalar string value to store for the custom field, or null to clear an optional custom field. */
  value?: InputMaybe<Scalars["String"]["input"]>;
};

/** A named, saved configuration for a resource list. */
export type CustomView = {
  /** Arguments to replay on the registered list. */
  definition: CustomViewDefinition;
  /** Stable view identifier. */
  id: Scalars["ID"]["output"];
  /** Name displayed in the list of views. */
  name: Scalars["String"]["output"];
  /** Registered resource whose list accepts this definition. */
  resourceType: CustomViewResourceType;
};

/** Reusable list arguments in their public GraphQL variable format. */
export type CustomViewDefinition = {
  __typename?: "CustomViewDefinition";
  /** Structured filter accepted by the target connection. */
  filter?: Maybe<Scalars["JSONObject"]["output"]>;
  /** Public sort field and direction. */
  orderBy?: Maybe<CustomViewOrder>;
  /** Search expression accepted by the target connection. */
  query?: Maybe<Scalars["String"]["output"]>;
};

/** Search, filters and ordering to save together. */
export type CustomViewDefinitionInput = {
  /** Structured filter accepted by the target connection. */
  filter?: InputMaybe<Scalars["JSONObject"]["input"]>;
  /** Public sort field and direction. */
  orderBy?: InputMaybe<CustomViewOrderInput>;
  /** Search expression accepted by the target connection. */
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** Ordering saved with a custom view. */
export type CustomViewOrder = {
  __typename?: "CustomViewOrder";
  /** Direction in which to order matching records. */
  direction: OrderDirection;
  /** GraphQL order field of the target connection, such as UPDATED_AT. */
  field: Scalars["String"]["output"];
};

/** Public connection order to save. */
export type CustomViewOrderInput = {
  /** Direction in which to order matching records. */
  direction: OrderDirection;
  /** GraphQL order field of the target connection, such as UPDATED_AT. */
  field: Scalars["String"]["input"];
};

/** Registered list resources for saved views. */
export const CustomViewResourceType = {
  /** Views of ISSUE resources. */
  ISSUE: "ISSUE",
  /** Views of PROJECT resources. */
  PROJECT: "PROJECT",
  /** Views of WORKSPACE_FILE resources. */
  WORKSPACE_FILE: "WORKSPACE_FILE",
} as const;

export type CustomViewResourceType =
  (typeof CustomViewResourceType)[keyof typeof CustomViewResourceType];
/** Payload returned after permanently deleting a platform user account. */
export type DeleteUserPayload = {
  __typename?: "DeleteUserPayload";
  /** UUID of the deleted user account. */
  id: Scalars["ID"]["output"];
};

/** Payload returned after permanently deleting a workspace. */
export type DeleteWorkspacePayload = {
  __typename?: "DeleteWorkspacePayload";
  /** UUID of the deleted workspace. */
  id: Scalars["ID"]["output"];
};

/** Processing and storage lifecycle status of a managed file. Only `READY` files expose a downloadable `url`. */
export const FileStatus = {
  /** File has been marked for deletion and is awaiting background object-storage cleanup. */
  DELETING: "DELETING",
  /** File ingestion or validation failed permanently. */
  FAILED: "FAILED",
  /** File record has been created and is queued for ingestion. */
  PENDING: "PENDING",
  /** File content is currently being downloaded, validated, and stored. */
  PROCESSING: "PROCESSING",
  /** File is stored and available for download via a signed URL. */
  READY: "READY",
} as const;

export type FileStatus = (typeof FileStatus)[keyof typeof FileStatus];
/** Interface implemented by workspace domain resources that support dynamic custom field values. */
export type HasCustomFields = {
  /** Reads a single custom field on this resource by its definition `key`. Returns null if the definition does not exist or the caller lacks read access. */
  customField?: Maybe<CustomField>;
  /** Reads multiple custom fields on this resource in the same order as `keys`, returning null entries for unknown or unreadable keys. */
  customFields: Array<Maybe<CustomField>>;
};

/** Interface implemented by workspace domain resources that support dynamic custom field values. */
export type HasCustomFieldsCustomFieldArgs = {
  key: Scalars["String"]["input"];
};

/** Interface implemented by workspace domain resources that support dynamic custom field values. */
export type HasCustomFieldsCustomFieldsArgs = {
  keys: Array<Scalars["String"]["input"]>;
};

/** A resource with references to managed workspace files. */
export type HasWorkspaceFileReferences = {
  /** Managed workspace files actively referenced by this resource. */
  files: WorkspaceFileConnection;
};

/** A resource with references to managed workspace files. */
export type HasWorkspaceFileReferencesFilesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFileFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceFileOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type Issue = HasCustomFields &
  HasWorkspaceFileReferences & {
    __typename?: "Issue";
    /** When the resource was archived, in UTC. Null while active, including after unarchiving. Archived resources remain stored and can be restored, but are excluded from lists unless `includeArchived` is true. */
    archivedAt?: Maybe<Scalars["DateTime"]["output"]>;
    /** The workspace member who archived the resource. Null while active or if the member is no longer visible in the workspace. */
    archivedBy?: Maybe<WorkspaceMember>;
    /** The workspace member assigned to the issue. Null if unassigned or if the member is no longer visible in the workspace. */
    assignee?: Maybe<WorkspaceMember>;
    /** When the issue entered a canceled or duplicate issue status, in UTC. Cleared when moved out of those status categories. */
    canceledAt?: Maybe<Scalars["DateTime"]["output"]>;
    /** Direct sub-issues under this issue, ordered by `subIssuePosition` ascending by default. Read each child’s `children` connection to traverse deeper levels. */
    children: IssueConnection;
    /** Comments posted on this issue, ordered chronologically by `createdAt` ascending by default. */
    comments: CommentConnection;
    /** When the issue entered a completed issue status, in UTC. Null when the issue is not in a completed status. */
    completedAt?: Maybe<Scalars["DateTime"]["output"]>;
    /** When the resource was created, in UTC. */
    createdAt: Scalars["DateTime"]["output"];
    /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
    createdBy?: Maybe<WorkspaceMember>;
    /** Reads a single custom field on this resource by its definition `key`. Returns null if the definition does not exist or the caller lacks read access. */
    customField?: Maybe<CustomField>;
    /** Reads multiple custom fields on this resource in the same order as `keys`, returning null entries for unknown or unreadable keys. */
    customFields: Array<Maybe<CustomField>>;
    /** The issue description in Markdown with embedded workspace file URLs signed on read, or null if no description is stored. */
    description?: Maybe<Scalars["String"]["output"]>;
    /** The issue due date in YYYY-MM-DD format, or null if unset. */
    dueDate?: Maybe<Scalars["Date"]["output"]>;
    /** Estimated effort in positive integer points from 1 to 100. Null if the issue has not been estimated. */
    estimate?: Maybe<Scalars["Int"]["output"]>;
    /** Managed workspace files actively referenced by this resource. */
    files: WorkspaceFileConnection;
    /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
    id: Scalars["ID"]["output"];
    /** Incoming issue relations where this issue is the target `relatedIssue` and the source issue is not in the trash. Combine with `relations` to inspect all links involving this issue. */
    inverseRelations: IssueRelationConnection;
    /** Labels assigned to this issue, ordered by `name` ascending by default. */
    labels: IssueLabelConnection;
    /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
    lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
    /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
    lastModifiedBy?: Maybe<WorkspaceMember>;
    /** Sequential issue number unique within the workspace, starting at 1. */
    number: Scalars["Int"]["output"];
    /** The parent issue. Null if this is a top-level issue or if the parent issue is currently in the trash. */
    parent?: Maybe<Issue>;
    /** Lexicographical sort key ordering the issue in manually sorted workspace lists, with lower values first. */
    position: Scalars["String"]["output"];
    /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Null means no priority. */
    priority?: Maybe<Scalars["Int"]["output"]>;
    /** The project that the issue belongs to. Null if the issue is not associated with any project. */
    project?: Maybe<Project>;
    /** Outgoing issue relations where this issue is the source `issue` and the target issue is not in the trash. Also read `inverseRelations` to find incoming and symmetric `RELATED` links. */
    relations: IssueRelationConnection;
    /** When the issue first entered a started or completed issue status, in UTC. Cleared when moved back to triage, backlog, or an unstarted status. */
    startedAt?: Maybe<Scalars["DateTime"]["output"]>;
    /** The issue’s current issue status in the workspace. Its `type` determines lifecycle category and timestamps. */
    status: IssueStatus;
    /** Lexicographical sort key ordering this issue among direct sub-issues of the same parent, with lower values first. Null for top-level issues. */
    subIssuePosition?: Maybe<Scalars["String"]["output"]>;
    /** The issue title shown in lists and headers. */
    title: Scalars["String"]["output"];
    /** When the resource was moved to the trash, in UTC. Null while not in the trash, including after restoration. Trashed resources are excluded from lists unless `includeTrashed` is true and can be restored during the 30-day retention period. */
    trashedAt?: Maybe<Scalars["DateTime"]["output"]>;
    /** The workspace member who moved the resource to the trash. Null while not in the trash or if the member is no longer visible in the workspace. */
    trashedBy?: Maybe<WorkspaceMember>;
    /** When the resource record was last updated, in UTC. */
    updatedAt: Scalars["DateTime"]["output"];
  };

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueChildrenArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueCommentsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["CommentFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<CommentOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueCustomFieldArgs = {
  key: Scalars["String"]["input"];
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueCustomFieldsArgs = {
  keys: Array<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueFilesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFileFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceFileOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueInverseRelationsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["IssueRelationFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueRelationOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueLabelsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["IssueLabelFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueLabelOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A work item in a workspace with a title, issue status, and optional assignee, project, parent issue, labels, and custom fields. */
export type IssueRelationsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["IssueRelationFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueRelationOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of issues and pagination metadata. */
export type IssueConnection = {
  __typename?: "IssueConnection";
  /** A list of edges. */
  edges: Array<IssueEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one Issue and a cursor during pagination. */
export type IssueEdge = {
  __typename?: "IssueEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of IssueEdge. */
  node: Issue;
};

/** A workspace label used to categorize and filter issues, such as Bug or Feature. */
export type IssueLabel = {
  __typename?: "IssueLabel";
  /** The label’s color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color: Scalars["String"]["output"];
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
  createdBy?: Maybe<WorkspaceMember>;
  /** Optional description explaining when to apply the label. Null if none is set. */
  description?: Maybe<Scalars["String"]["output"]>;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** The label’s display name, unique within the workspace. */
  name: Scalars["String"]["output"];
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of workspace issue labels and pagination metadata. */
export type IssueLabelConnection = {
  __typename?: "IssueLabelConnection";
  /** A list of edges. */
  edges: Array<IssueLabelEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one IssueLabel and a cursor during pagination. */
export type IssueLabelEdge = {
  __typename?: "IssueLabelEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of IssueLabelEdge. */
  node: IssueLabel;
};

/** Ordering options for issue label connections. */
export type IssueLabelOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order issue labels by. */
  field: IssueLabelOrderField;
};

/** Properties by which issue label connections can be ordered. */
export const IssueLabelOrderField = {
  /** Order issue labels by unique identifier. */
  ID: "ID",
  /** Order issue labels by `name`. */
  NAME: "NAME",
} as const;

export type IssueLabelOrderField =
  (typeof IssueLabelOrderField)[keyof typeof IssueLabelOrderField];
/** Ordering options for issue connections. */
export type IssueOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order issues by. */
  field: IssueOrderField;
};

/** Properties by which issue connections can be ordered. */
export const IssueOrderField = {
  /** Order issues by `canceled_at`. */
  CANCELED_AT: "CANCELED_AT",
  /** Order issues by `completed_at`. */
  COMPLETED_AT: "COMPLETED_AT",
  /** Order issues by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order issues by `due_date`. */
  DUE_DATE: "DUE_DATE",
  /** Order issues by `estimate`. */
  ESTIMATE: "ESTIMATE",
  /** Order issues by unique identifier. */
  ID: "ID",
  /** Order issues by `number`. */
  NUMBER: "NUMBER",
  /** Order issues by `position`. */
  POSITION: "POSITION",
  /** Order issues by `priority`. */
  PRIORITY: "PRIORITY",
  /** Order issues by `started_at`. */
  STARTED_AT: "STARTED_AT",
  /** Order issues by `sub_issue_position`. */
  SUB_ISSUE_POSITION: "SUB_ISSUE_POSITION",
  /** Order issues by `title`. */
  TITLE: "TITLE",
  /** Order issues by `updated_at`. */
  UPDATED_AT: "UPDATED_AT",
} as const;

export type IssueOrderField =
  (typeof IssueOrderField)[keyof typeof IssueOrderField];
/** A typed relationship between two issues in the same workspace, with `issue` as the source and `relatedIssue` as the target. For `BLOCKS`, the source blocks the target; for `DUPLICATE`, the source is a duplicate of the target. `RELATED` links are non-directional, so read both `relations` and `inverseRelations` to inspect all links on an issue. */
export type IssueRelation = {
  __typename?: "IssueRelation";
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
  createdBy?: Maybe<WorkspaceMember>;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** The source issue of the relation. It blocks or duplicates `relatedIssue` when the relation has that type. */
  issue: Issue;
  /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** The target issue of the relation. It is blocked by `issue` for `BLOCKS`, or is the canonical original issue for `DUPLICATE`. */
  relatedIssue: Issue;
  /** How `issue` relates to `relatedIssue`: `BLOCKS`, `DUPLICATE`, or `RELATED`. */
  type: IssueRelationType;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of issue relations and pagination metadata. */
export type IssueRelationConnection = {
  __typename?: "IssueRelationConnection";
  /** A list of edges. */
  edges: Array<IssueRelationEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one IssueRelation and a cursor during pagination. */
export type IssueRelationEdge = {
  __typename?: "IssueRelationEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of IssueRelationEdge. */
  node: IssueRelation;
};

/** Ordering options for issue relation connections. */
export type IssueRelationOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order issue relations by. */
  field: IssueRelationOrderField;
};

/** Properties by which issue relation connections can be ordered. */
export const IssueRelationOrderField = {
  /** Order issue relations by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order issue relations by unique identifier. */
  ID: "ID",
  /** Order issue relations by `updated_at`. */
  UPDATED_AT: "UPDATED_AT",
} as const;

export type IssueRelationOrderField =
  (typeof IssueRelationOrderField)[keyof typeof IssueRelationOrderField];
/** The type of relationship between two issues. */
export const IssueRelationType = {
  /** Directed dependency where the source `issue` blocks progress on the target `relatedIssue`. */
  BLOCKS: "BLOCKS",
  /** Directed link marking the source `issue` as a duplicate of the canonical target `relatedIssue`, transitioning the source issue into a duplicate or canceled issue status. */
  DUPLICATE: "DUPLICATE",
  /** Symmetric non-directional link between two related issues, stored canonically by UUID order. */
  RELATED: "RELATED",
} as const;

export type IssueRelationType =
  (typeof IssueRelationType)[keyof typeof IssueRelationType];
/** An issue status in a workspace’s workflow, such as Backlog, Todo, In progress, or Done. Names and colors are customizable, while `type` determines lifecycle behavior and timestamps. */
export type IssueStatus = {
  __typename?: "IssueStatus";
  /** When the issue status was archived, in UTC. Null while the issue status is active. */
  archivedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The display color of the issue status as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. */
  color: Scalars["String"]["output"];
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Optional description explaining when issues belong in this issue status. Null if none is set. */
  description?: Maybe<Scalars["String"]["output"]>;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** Issues currently in this issue status, with cursor pagination and optional filters. Archived and trashed issues are excluded unless requested. */
  issues: IssueConnection;
  /** The human-readable name of the issue status, case-insensitively unique within the workspace. */
  name: Scalars["String"]["output"];
  /** Lexicographical display position of the issue status within its `type` category, with lower values first. */
  position: Scalars["String"]["output"];
  /** The immutable workflow category of this status (`TRIAGE`, `BACKLOG`, `UNSTARTED`, `STARTED`, `COMPLETED`, `CANCELED`, or `DUPLICATE`). */
  type: IssueStatusType;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** An issue status in a workspace’s workflow, such as Backlog, Todo, In progress, or Done. Names and colors are customizable, while `type` determines lifecycle behavior and timestamps. */
export type IssueStatusIssuesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of workspace issue statuses and pagination metadata. */
export type IssueStatusConnection = {
  __typename?: "IssueStatusConnection";
  /** A list of edges. */
  edges: Array<IssueStatusEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one IssueStatus and a cursor during pagination. */
export type IssueStatusEdge = {
  __typename?: "IssueStatusEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of IssueStatusEdge. */
  node: IssueStatus;
};

/** Ordering options for issue status connections. */
export type IssueStatusOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order issue statuses by. */
  field: IssueStatusOrderField;
};

/** Properties by which issue status connections can be ordered. */
export const IssueStatusOrderField = {
  /** Order issue statuses by unique identifier. */
  ID: "ID",
  /** Order issue statuses by `position`. */
  POSITION: "POSITION",
} as const;

export type IssueStatusOrderField =
  (typeof IssueStatusOrderField)[keyof typeof IssueStatusOrderField];
/** The lifecycle category of an issue status, determining how issue timestamps and duplicate relations behave. */
export const IssueStatusType = {
  /** Deferred open category for accepted issues that are not yet scheduled for active work. */
  BACKLOG: "BACKLOG",
  /** Closed category for work that will not be completed; records `canceledAt` and clears `completedAt`. */
  CANCELED: "CANCELED",
  /** Closed finished category for resolved work; records `completedAt` (and `startedAt` if not already set) and clears `canceledAt`. */
  COMPLETED: "COMPLETED",
  /** Closed category for issues marked as duplicates of another issue; records `canceledAt` and clears `completedAt`. */
  DUPLICATE: "DUPLICATE",
  /** Active in-progress category; records `startedAt` when an issue first enters it and clears `completedAt` and `canceledAt`. */
  STARTED: "STARTED",
  /** Incoming intake category for newly reported issues awaiting review before entering the backlog or active queue. */
  TRIAGE: "TRIAGE",
  /** Planned open category for issues ready to be picked up next; clears `startedAt`, `completedAt`, and `canceledAt`. */
  UNSTARTED: "UNSTARTED",
} as const;

export type IssueStatusType =
  (typeof IssueStatusType)[keyof typeof IssueStatusType];
/** Payload returned after the current user leaves the selected workspace. */
export type LeaveWorkspacePayload = {
  __typename?: "LeaveWorkspacePayload";
  /** UUID of the removed `WorkspaceMember` record. */
  memberId: Scalars["ID"]["output"];
};

/** Relative anchor for manually reordering an issue or sub-issue. Supply exactly one of `beforeId` or `afterId`. */
export type MoveIssueInput = {
  /** UUID of the active anchor issue (or sibling sub-issue) after which the moved issue should be placed. */
  afterId?: InputMaybe<Scalars["ID"]["input"]>;
  /** UUID of the active anchor issue (or sibling sub-issue) before which the moved issue should be placed. */
  beforeId?: InputMaybe<Scalars["ID"]["input"]>;
};

/** Relative anchor for reordering an issue status within its `type` category. Supply exactly one of `beforeId` or `afterId`. */
export type MoveIssueStatusInput = {
  /** UUID of another issue status in the same `type` category after which the status should be placed. */
  afterId?: InputMaybe<Scalars["ID"]["input"]>;
  /** UUID of another issue status in the same `type` category before which the status should be placed. */
  beforeId?: InputMaybe<Scalars["ID"]["input"]>;
};

/** Relative anchor for reordering a project status within its `type` category. Supply exactly one of `beforeId` or `afterId`. */
export type MoveProjectStatusInput = {
  /** UUID of another project status in the same `type` category after which the status should be placed. */
  afterId?: InputMaybe<Scalars["ID"]["input"]>;
  /** UUID of another project status in the same `type` category before which the status should be placed. */
  beforeId?: InputMaybe<Scalars["ID"]["input"]>;
};

export type Mutation = {
  __typename?: "Mutation";
  /** Accepts a pending workspace invitation addressed to the current user's email and creates their membership. */
  acceptWorkspaceInvitation: AcceptWorkspaceInvitationPayload;
  /** Directly adds an existing user (by email) or creates a service-account member in the selected workspace. */
  addWorkspaceMember: AddWorkspaceMemberPayload;
  /** Archives an active issue so it is hidden from default issue lists while remaining available for restoration via `unarchiveIssue`. Fails if the issue is currently in the trash. */
  archiveIssue: Issue;
  /** Archives an active project so it is hidden from default project lists while remaining restorable via `unarchiveProject`. Fails if the project is currently in the trash. */
  archiveProject: Project;
  /** Archives a project status with no active projects assigned. Each category must retain an active status. */
  archiveProjectStatus: ProjectStatus;
  /** Bans a user account from authenticating and revokes all of their active sessions. */
  banUser: BanUserPayload;
  /** Revokes a pending workspace invitation in the selected workspace before it is accepted. */
  cancelWorkspaceInvitation: CancelWorkspaceInvitationPayload;
  /** Initiates or applies a primary email address change for the current authenticated user. */
  changeCurrentUserEmail: Scalars["Boolean"]["output"];
  /** Changes the current authenticated user's password after verifying their existing password. */
  changeCurrentUserPassword: AuthChangePasswordResultType;
  /** Starts a new empty AI assistant conversation for the current caller in the active workspace. */
  createAgentConversation: AgentConversation;
  /** Creates a personal or workspace-shared AI assistant skill in the current workspace. */
  createAgentSkill: AgentSkill;
  /** Creates a new Markdown comment on an active issue. */
  createComment: Comment;
  /** Creates a new custom field definition for a domain resource type in the current workspace. */
  createCustomFieldDefinition: CustomFieldDefinition;
  /** Creates a new issue in the current workspace and returns it with its assigned sequential `number`. */
  createIssue: Issue;
  /** Creates a typed relationship between two distinct active issues in the workspace. */
  createIssueRelation: IssueRelation;
  /** Creates a new issue status in the current workspace. Requires workspace update permission. */
  createIssueStatus: IssueStatus;
  /** Creates a new issue label in the current workspace. */
  createLabel: IssueLabel;
  /** Creates a new project in the current workspace. */
  createProject: Project;
  /** Creates a new project label in the current workspace. */
  createProjectLabel: ProjectLabel;
  /** Creates a new project status in the current workspace. Requires workspace update permission. */
  createProjectStatus: ProjectStatus;
  /** Creates a new non-interactive platform system account owned independently of individual users. */
  createSystemAccount: SystemAccount;
  /** Issues a new system-account API key and returns its plaintext token once. */
  createSystemApiKey: CreateSystemApiKeyResult;
  /** Creates presigned multipart `POST` upload targets in temporary storage for a batch of files. */
  createTemporaryFileUploads: Array<TemporaryFileUpload>;
  /** Administratively creates a new platform user account with credential login. */
  createUser: CreateUserPayload;
  /** Issues a new personal API key for the current authenticated user and returns its plaintext token once. */
  createUserApiKey: CreateUserApiKeyResult;
  /** Creates a new workspace with the current authenticated user as its initial owner. */
  createWorkspace: CreateWorkspacePayload;
  /** Issues a new workspace API key in the selected workspace and returns its plaintext token once. */
  createWorkspaceApiKey: CreateWorkspaceApiKeyResult;
  /** Save a new workspace view. */
  createWorkspaceCustomView: WorkspaceCustomView;
  /** Imports a staged source URL into a workspace-owned managed file and schedules background ingestion. */
  createWorkspaceFile: WorkspaceFile;
  /** Creates and sends a new email invitation to join the selected workspace. */
  createWorkspaceInvitation: CreateWorkspaceInvitationPayload;
  /** Permanently deletes an AI assistant skill by UUID and returns its UUID. Deleting a workspace-shared skill requires workspace update permission. */
  deleteAgentSkill: Scalars["ID"]["output"];
  /** Permanently deletes a comment on an active issue and returns its UUID. Permitted for the comment author or members with workspace update permission. */
  deleteComment: Scalars["ID"]["output"];
  /** Requests or confirms permanent deletion of the current authenticated user account. */
  deleteCurrentUser: AuthDeleteUserResultType;
  /** Soft-deletes a custom field definition in the current workspace and returns its UUID. */
  deleteCustomFieldDefinition: Scalars["ID"]["output"];
  /** Moves an issue to the trash for 30-day retention, or permanently deletes it immediately when `permanentlyDelete` is true (requires workspace update permission) and detaches direct sub-issues to top-level. Returns the UUID of the deleted issue. */
  deleteIssue: Scalars["ID"]["output"];
  /** Removes an issue relation by UUID without reverting the issue status of either issue, and returns the deleted relation UUID. */
  deleteIssueRelation: Scalars["ID"]["output"];
  /** Permanently deletes an issue label from the workspace, removing it from any assigned issues, and returns the deleted label UUID. */
  deleteLabel: Scalars["ID"]["output"];
  /** Administratively deletes any workspace across the platform by UUID. Requires platform `workspace:delete-any` permission. */
  deletePlatformWorkspace: Workspace;
  /** Moves a project to the trash for 30-day retention and returns its UUID. You can restore it with `unarchiveProject` during the retention window; once purged, associated issues remain intact with `project` cleared to null. */
  deleteProject: Scalars["ID"]["output"];
  /** Permanently deletes a project label from the workspace, removing it from any assigned projects, and returns the deleted label UUID. */
  deleteProjectLabel: Scalars["ID"]["output"];
  /** Permanently deletes a platform system account and invalidates all of its API keys. */
  deleteSystemAccount: SystemAccount;
  /** Permanently deletes a platform user account by UUID. */
  deleteUser: DeleteUserPayload;
  /** Permanently deletes the selected workspace and all of its tenant resources. */
  deleteWorkspace: DeleteWorkspacePayload;
  /** Delete an owned workspace view and return its ID. */
  deleteWorkspaceCustomView: Scalars["ID"]["output"];
  /** Marks an unreferenced workspace-owned file for deletion and background storage cleanup, returning its UUID. */
  deleteWorkspaceFile: Scalars["ID"]["output"];
  /** Starts an administrative impersonation session acting as the target user. */
  impersonateUser: User;
  /** Removes the current user's membership from the selected workspace. */
  leaveWorkspace: LeaveWorkspacePayload;
  /** Initiates an OAuth flow to link an external social or OpenID Connect account to the current user. */
  linkCurrentUserAccount: AuthLinkSocialAccountResultType;
  /** Reorders an active issue in manually sorted workspace lists relative to another active issue. */
  moveIssue: Issue;
  /** Reorders an issue status relative to another issue status in the same `type` category. Requires workspace update permission. */
  moveIssueStatus: IssueStatus;
  /** Reorders a project status relative to another project status in the same `type` category. Requires workspace update permission. */
  moveProjectStatus: ProjectStatus;
  /** Reorders an active sub-issue among its parent’s direct sub-issues without changing its workspace-wide `position`. */
  moveSubIssue: Issue;
  /** Declines a pending workspace invitation addressed to the current user's email. */
  rejectWorkspaceInvitation: RejectWorkspaceInvitationPayload;
  /** Removes a member or deletes a service account from the selected workspace. */
  removeWorkspaceMember: RemoveWorkspaceMemberPayload;
  /** Sends a password-reset link if the email belongs to an existing account, returning an enumeration-safe response. */
  requestPasswordReset: AuthRequestPasswordResetResultType;
  /** Resets an account password using a valid one-time password-reset token. */
  resetPassword: Scalars["Boolean"]["output"];
  /** Revokes all active sessions belonging to the current user except the session making this request. */
  revokeCurrentUserOtherSessions: Scalars["Boolean"]["output"];
  /** Revokes a single active session belonging to the current authenticated user by UUID. */
  revokeCurrentUserSession: Scalars["Boolean"]["output"];
  /** Revokes every active session belonging to the current authenticated user, including the current session. */
  revokeCurrentUserSessions: Scalars["Boolean"]["output"];
  /** Administratively revokes a single active session belonging to the specified user. */
  revokeSession: Scalars["Boolean"]["output"];
  /** Permanently revokes a system-account API key while retaining its audit metadata. */
  revokeSystemApiKey: SystemApiKey;
  /** Permanently revokes a personal API key while retaining its audit metadata. */
  revokeUserApiKey: UserApiKey;
  /** Administratively revokes all active sessions belonging to the specified user. */
  revokeUserSessions: Scalars["Boolean"]["output"];
  /** Permanently revokes a workspace API key while retaining its audit metadata. */
  revokeWorkspaceApiKey: WorkspaceApiKey;
  /** Sends an email-address verification link to the specified user email. */
  sendVerificationEmail: Scalars["Boolean"]["output"];
  /** Sets an initial credential password on a social-only authenticated user account. */
  setCurrentUserPassword: Scalars["Boolean"]["output"];
  /** Replaces the full set of labels assigned to an active issue and returns the resulting labels. */
  setIssueLabels: Array<IssueLabel>;
  /** Replaces the full set of labels assigned to an active project and returns the resulting labels. */
  setProjectLabels: Array<ProjectLabel>;
  /** Administratively replaces the credential password for a user account. */
  setUserPassword: Scalars["Boolean"]["output"];
  /** Replaces the explicit platform permission overrides stored on a user account. */
  setUserPermissions: SetUserPermissionsPayload;
  /** Replaces the platform roles assigned to a user account. */
  setUserRoles: SetUserRolesPayload;
  /** Replaces the explicit workspace permission overrides stored on a member. */
  setWorkspaceMemberPermissions: SetWorkspaceMemberPermissionsPayload;
  /** Replaces the workspace roles assigned to a member in the selected workspace. */
  setWorkspaceMemberRoles: SetWorkspaceMemberRolesPayload;
  /** Authenticates a user with an email address and password and establishes a session. */
  signIn: AuthSignInResultType;
  /** Initiates a social or OpenID Connect authentication flow and returns the provider authorization URL. */
  signInSocial: AuthSignInSocialResultType;
  /** Terminates the current session and clears the authentication session cookie. */
  signOut: Scalars["Boolean"]["output"];
  /** Registers a new user account with an email address and password. */
  signUp: SignUpPayload;
  /** Ends the current impersonation session and restores the original administrator session, or returns null if not impersonating. */
  stopImpersonating?: Maybe<User>;
  /** Restores an archived issue or a trashed issue still within the 30-day retention period back to active issue lists. */
  unarchiveIssue: Issue;
  /** Restores an archived project or a trashed project still within the 30-day retention period back to active project lists. */
  unarchiveProject: Project;
  /** Restores an archived project status so projects can be assigned to it again. */
  unarchiveProjectStatus: ProjectStatus;
  /** Lifts an active ban on a platform user account. */
  unbanUser: UnbanUserPayload;
  /** Unlinks a connected authentication provider account from the current user. */
  unlinkCurrentUserAccount: Scalars["Boolean"]["output"];
  /** Updates an existing AI assistant skill by UUID. Updating a workspace-shared skill requires workspace update permission. */
  updateAgentSkill: AgentSkill;
  /** Updates the Markdown body of an existing comment on an active issue. Restricted to the comment’s original author. */
  updateComment: Comment;
  /** Updates the display name or avatar image of the current authenticated user. */
  updateCurrentUser: Scalars["Boolean"]["output"];
  /** Updates an existing custom field definition in the current workspace. */
  updateCustomFieldDefinition: CustomFieldDefinition;
  /** Updates an active issue by UUID and returns its updated status. Omitted fields keep their current values. */
  updateIssue: Issue;
  /** Updates an existing issue relation’s type or connected issues. Omitted fields remain unchanged. */
  updateIssueRelation: IssueRelation;
  /** Updates an issue status’s name, color, or description. Requires workspace update permission. */
  updateIssueStatus: IssueStatus;
  /** Updates an existing issue label by UUID. Omitted fields keep their current values. */
  updateLabel: IssueLabel;
  /** Administratively updates any workspace across the platform by UUID. Requires platform `workspace:update-any` permission. */
  updatePlatformWorkspace: Workspace;
  /** Updates an active project by UUID and returns its updated state. Omitted fields keep their current values. */
  updateProject: Project;
  /** Updates an existing project label by UUID. Omitted fields keep their current values. */
  updateProjectLabel: ProjectLabel;
  /** Updates a project status’s name, color, description, or indefinite flag. Requires workspace update permission. */
  updateProjectStatus: ProjectStatus;
  /** Updates the name, enabled state, or platform permission ceiling of a system account. */
  updateSystemAccount: SystemAccount;
  /** Updates the display name, expiration, or permissions of an active system-account API key. */
  updateSystemApiKey: SystemApiKey;
  /** Administratively updates profile or email fields on a platform user account. */
  updateUser: UpdateUserPayload;
  /** Updates the display name, expiration, or permissions of an active personal API key. */
  updateUserApiKey: UserApiKey;
  /** Updates the display name or URL slug of the selected workspace. */
  updateWorkspace: UpdateWorkspacePayload;
  /** Updates the display name, expiration, or permissions of an active workspace API key. */
  updateWorkspaceApiKey: WorkspaceApiKey;
  /** Change an owned workspace view. */
  updateWorkspaceCustomView: WorkspaceCustomView;
  /** Updates the display filename or alternative text of a workspace-owned file. */
  updateWorkspaceFile: WorkspaceFile;
  /** Updates a workspace member's workspace-scoped display name, contact email, or active status. */
  updateWorkspaceMember?: Maybe<UpdateWorkspaceMemberPayload>;
};

export type MutationAcceptWorkspaceInvitationArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationAddWorkspaceMemberArgs = {
  input: AddWorkspaceMemberInput;
};

export type MutationArchiveIssueArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationArchiveProjectArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationArchiveProjectStatusArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationBanUserArgs = {
  id: Scalars["ID"]["input"];
  input?: InputMaybe<BanUserInput>;
};

export type MutationCancelWorkspaceInvitationArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationChangeCurrentUserEmailArgs = {
  input: AuthChangeEmailInput;
};

export type MutationChangeCurrentUserPasswordArgs = {
  input: AuthChangePasswordInput;
};

export type MutationCreateAgentSkillArgs = {
  input: CreateAgentSkillInput;
};

export type MutationCreateCommentArgs = {
  input: CreateCommentInput;
};

export type MutationCreateCustomFieldDefinitionArgs = {
  input: CreateCustomFieldDefinitionInput;
};

export type MutationCreateIssueArgs = {
  input: CreateIssueInput;
};

export type MutationCreateIssueRelationArgs = {
  input: CreateIssueRelationInput;
};

export type MutationCreateIssueStatusArgs = {
  input: CreateIssueStatusInput;
};

export type MutationCreateLabelArgs = {
  input: CreateLabelInput;
};

export type MutationCreateProjectArgs = {
  input: CreateProjectInput;
};

export type MutationCreateProjectLabelArgs = {
  input: CreateProjectLabelInput;
};

export type MutationCreateProjectStatusArgs = {
  input: CreateProjectStatusInput;
};

export type MutationCreateSystemAccountArgs = {
  input: CreateSystemAccountInput;
};

export type MutationCreateSystemApiKeyArgs = {
  input: CreateSystemApiKeyInput;
};

export type MutationCreateTemporaryFileUploadsArgs = {
  input: Array<TemporaryFileUploadInput>;
};

export type MutationCreateUserArgs = {
  input: CreateUserInput;
};

export type MutationCreateUserApiKeyArgs = {
  input: CreateUserApiKeyInput;
};

export type MutationCreateWorkspaceArgs = {
  input: CreateWorkspaceInput;
};

export type MutationCreateWorkspaceApiKeyArgs = {
  input: CreateWorkspaceApiKeyInput;
};

export type MutationCreateWorkspaceCustomViewArgs = {
  input: CreateWorkspaceCustomViewInput;
};

export type MutationCreateWorkspaceFileArgs = {
  input: CreateWorkspaceFileInput;
};

export type MutationCreateWorkspaceInvitationArgs = {
  input: CreateWorkspaceInvitationInput;
};

export type MutationDeleteAgentSkillArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteCommentArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteCurrentUserArgs = {
  input?: InputMaybe<AuthDeleteUserInput>;
};

export type MutationDeleteCustomFieldDefinitionArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteIssueArgs = {
  id: Scalars["ID"]["input"];
  permanentlyDelete?: Scalars["Boolean"]["input"];
};

export type MutationDeleteIssueRelationArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteLabelArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeletePlatformWorkspaceArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteProjectArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteProjectLabelArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteSystemAccountArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteUserArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteWorkspaceArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteWorkspaceCustomViewArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationDeleteWorkspaceFileArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationImpersonateUserArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationLinkCurrentUserAccountArgs = {
  input: AuthLinkSocialAccountInput;
};

export type MutationMoveIssueArgs = {
  id: Scalars["ID"]["input"];
  input: MoveIssueInput;
};

export type MutationMoveIssueStatusArgs = {
  id: Scalars["ID"]["input"];
  input: MoveIssueStatusInput;
};

export type MutationMoveProjectStatusArgs = {
  id: Scalars["ID"]["input"];
  input: MoveProjectStatusInput;
};

export type MutationMoveSubIssueArgs = {
  id: Scalars["ID"]["input"];
  input: MoveIssueInput;
};

export type MutationRejectWorkspaceInvitationArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationRemoveWorkspaceMemberArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationRequestPasswordResetArgs = {
  input: AuthRequestPasswordResetInput;
};

export type MutationResetPasswordArgs = {
  input: AuthResetPasswordInput;
};

export type MutationRevokeCurrentUserSessionArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationRevokeSessionArgs = {
  id: Scalars["ID"]["input"];
  userId: Scalars["ID"]["input"];
};

export type MutationRevokeSystemApiKeyArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationRevokeUserApiKeyArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationRevokeUserSessionsArgs = {
  userId: Scalars["ID"]["input"];
};

export type MutationRevokeWorkspaceApiKeyArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationSendVerificationEmailArgs = {
  input: AuthSendVerificationEmailInput;
};

export type MutationSetCurrentUserPasswordArgs = {
  newPassword: Scalars["String"]["input"];
};

export type MutationSetIssueLabelsArgs = {
  input: SetIssueLabelsInput;
};

export type MutationSetProjectLabelsArgs = {
  input: SetProjectLabelsInput;
};

export type MutationSetUserPasswordArgs = {
  id: Scalars["ID"]["input"];
  input: SetUserPasswordInput;
};

export type MutationSetUserPermissionsArgs = {
  id: Scalars["ID"]["input"];
  input: SetUserPermissionsInput;
};

export type MutationSetUserRolesArgs = {
  id: Scalars["ID"]["input"];
  input: SetUserRolesInput;
};

export type MutationSetWorkspaceMemberPermissionsArgs = {
  id: Scalars["ID"]["input"];
  input: SetWorkspaceMemberPermissionsInput;
};

export type MutationSetWorkspaceMemberRolesArgs = {
  id: Scalars["ID"]["input"];
  input: SetWorkspaceMemberRolesInput;
};

export type MutationSignInArgs = {
  input: AuthSignInInput;
};

export type MutationSignInSocialArgs = {
  input: AuthSignInSocialInput;
};

export type MutationSignUpArgs = {
  input: AuthSignUpInput;
};

export type MutationUnarchiveIssueArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationUnarchiveProjectArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationUnarchiveProjectStatusArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationUnbanUserArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationUnlinkCurrentUserAccountArgs = {
  id: Scalars["ID"]["input"];
};

export type MutationUpdateAgentSkillArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateAgentSkillInput;
};

export type MutationUpdateCommentArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateCommentInput;
};

export type MutationUpdateCurrentUserArgs = {
  input: AuthUpdateUserInput;
};

export type MutationUpdateCustomFieldDefinitionArgs = {
  input: UpdateCustomFieldDefinitionInput;
};

export type MutationUpdateIssueArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateIssueInput;
};

export type MutationUpdateIssueRelationArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateIssueRelationInput;
};

export type MutationUpdateIssueStatusArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateIssueStatusInput;
};

export type MutationUpdateLabelArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateLabelInput;
};

export type MutationUpdatePlatformWorkspaceArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceInput;
};

export type MutationUpdateProjectArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateProjectInput;
};

export type MutationUpdateProjectLabelArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateProjectLabelInput;
};

export type MutationUpdateProjectStatusArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateProjectStatusInput;
};

export type MutationUpdateSystemAccountArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateSystemAccountInput;
};

export type MutationUpdateSystemApiKeyArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateSystemApiKeyInput;
};

export type MutationUpdateUserArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateUserInput;
};

export type MutationUpdateUserApiKeyArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateUserApiKeyInput;
};

export type MutationUpdateWorkspaceArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceInput;
};

export type MutationUpdateWorkspaceApiKeyArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceApiKeyInput;
};

export type MutationUpdateWorkspaceCustomViewArgs = {
  input: UpdateWorkspaceCustomViewInput;
};

export type MutationUpdateWorkspaceFileArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceFileInput;
};

export type MutationUpdateWorkspaceMemberArgs = {
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceMemberInput;
};

/** Scopes supported by the workspace OAuth provider. */
export const OAuthScope = {
  /** Allows refreshing OAuth tokens without an active browser session. */
  OFFLINE_ACCESS: "OFFLINE_ACCESS",
  /** Grants the `project-management:read` permission. */
  PROJECT_MANAGEMENT__READ: "PROJECT_MANAGEMENT__READ",
  /** Grants the `project-management:write` permission. */
  PROJECT_MANAGEMENT__WRITE: "PROJECT_MANAGEMENT__WRITE",
} as const;

export type OAuthScope = (typeof OAuthScope)[keyof typeof OAuthScope];
/** An OAuth scope available for workspace consent. */
export type OAuthScopeOption = {
  __typename?: "OAuthScopeOption";
  /** GraphQL identifier for the scope. */
  scope: OAuthScope;
  /** Exact value used in the OAuth scope parameter. */
  value: Scalars["String"]["output"];
};

/** Whether connection results sort in ascending or descending order. */
export const OrderDirection = {
  /** Ascending order (smallest to largest, A to Z, or earliest to latest for timestamps). */
  ASC: "ASC",
  /** Descending order (largest to smallest, Z to A, or latest to earliest for timestamps). */
  DESC: "DESC",
} as const;

export type OrderDirection =
  (typeof OrderDirection)[keyof typeof OrderDirection];
/** Returns information about pagination in a connection, in accordance with the [Relay specification](https://relay.dev/graphql/connections.htm#sec-undefined.PageInfo). */
export type PageInfo = {
  __typename?: "PageInfo";
  /** The cursor of the last edge in the current page, or null if the page is empty. Pass as `after` with `first` to paginate forward. */
  endCursor?: Maybe<Scalars["String"]["output"]>;
  /** Whether there are more pages to fetch following the current page. */
  hasNextPage: Scalars["Boolean"]["output"];
  /** Whether there are any pages prior to the current page. */
  hasPreviousPage: Scalars["Boolean"]["output"];
  /** The cursor of the first edge in the current page, or null if the page is empty. Pass as `before` with `last` to paginate backward. */
  startCursor?: Maybe<Scalars["String"]["output"]>;
};

/** Password length bounds enforced for credential registration and password changes. */
export type PasswordPolicy = {
  __typename?: "PasswordPolicy";
  /** Maximum character length accepted for a password. */
  maxLength: Scalars["Int"]["output"];
  /** Minimum character length accepted for a password. */
  minLength: Scalars["Int"]["output"];
};

/** A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery. */
export type Project = HasCustomFields & {
  __typename?: "Project";
  /** When the resource was archived, in UTC. Null while active, including after unarchiving. Archived resources remain stored and can be restored, but are excluded from lists unless `includeArchived` is true. */
  archivedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who archived the resource. Null while active or if the member is no longer visible in the workspace. */
  archivedBy?: Maybe<WorkspaceMember>;
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
  createdBy?: Maybe<WorkspaceMember>;
  /** Reads a single custom field on this resource by its definition `key`. Returns null if the definition does not exist or the caller lacks read access. */
  customField?: Maybe<CustomField>;
  /** Reads multiple custom fields on this resource in the same order as `keys`, returning null entries for unknown or unreadable keys. */
  customFields: Array<Maybe<CustomField>>;
  /** Optional summary of the project’s scope and goals. Null if no description is set. */
  description?: Maybe<Scalars["String"]["output"]>;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** Issues associated with this project, with cursor pagination and optional filters. Archived and trashed issues are excluded unless requested. */
  issues: IssueConnection;
  /** Labels assigned to this project, ordered by `name` ascending by default. */
  labels: ProjectLabelConnection;
  /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** The name of the project. */
  name: Scalars["String"]["output"];
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Null means no priority. */
  priority?: Maybe<Scalars["Int"]["output"]>;
  /** The planned start date in YYYY-MM-DD format, or null if unset. */
  startDate?: Maybe<Scalars["Date"]["output"]>;
  /** The current lifecycle status of the project. */
  status: ProjectStatus;
  /** The target completion date in YYYY-MM-DD format, or null if unset. */
  targetDate?: Maybe<Scalars["Date"]["output"]>;
  /** When the resource was moved to the trash, in UTC. Null while not in the trash, including after restoration. Trashed resources are excluded from lists unless `includeTrashed` is true and can be restored during the 30-day retention period. */
  trashedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who moved the resource to the trash. Null while not in the trash or if the member is no longer visible in the workspace. */
  trashedBy?: Maybe<WorkspaceMember>;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery. */
export type ProjectCustomFieldArgs = {
  key: Scalars["String"]["input"];
};

/** A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery. */
export type ProjectCustomFieldsArgs = {
  keys: Array<Scalars["String"]["input"]>;
};

/** A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery. */
export type ProjectIssuesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A group of issues in a workspace that work toward a shared outcome, supporting custom fields, archiving, and trash recovery. */
export type ProjectLabelsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["ProjectLabelFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<ProjectLabelOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of projects and pagination metadata. */
export type ProjectConnection = {
  __typename?: "ProjectConnection";
  /** A list of edges. */
  edges: Array<ProjectEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one Project and a cursor during pagination. */
export type ProjectEdge = {
  __typename?: "ProjectEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of ProjectEdge. */
  node: Project;
};

/** A workspace label used to categorize and filter projects, such as Platform or Launch. */
export type ProjectLabel = {
  __typename?: "ProjectLabel";
  /** The label’s color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color: Scalars["String"]["output"];
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the resource. Null if created by a system process or if the member is no longer visible in the workspace. */
  createdBy?: Maybe<WorkspaceMember>;
  /** Optional description explaining when to apply the label. Null if none is set. */
  description?: Maybe<Scalars["String"]["output"]>;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** When a workspace member last modified the resource, in UTC. Null if the resource has not been modified by a member since creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the resource. Null if never modified by a member or if the member is no longer visible in the workspace. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** The label’s display name, unique within the workspace. */
  name: Scalars["String"]["output"];
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of workspace project labels and pagination metadata. */
export type ProjectLabelConnection = {
  __typename?: "ProjectLabelConnection";
  /** A list of edges. */
  edges: Array<ProjectLabelEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one ProjectLabel and a cursor during pagination. */
export type ProjectLabelEdge = {
  __typename?: "ProjectLabelEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of ProjectLabelEdge. */
  node: ProjectLabel;
};

/** Ordering options for project label connections. */
export type ProjectLabelOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order project labels by. */
  field: ProjectLabelOrderField;
};

/** Properties by which project label connections can be ordered. */
export const ProjectLabelOrderField = {
  /** Order project labels by unique identifier. */
  ID: "ID",
  /** Order project labels by `name`. */
  NAME: "NAME",
} as const;

export type ProjectLabelOrderField =
  (typeof ProjectLabelOrderField)[keyof typeof ProjectLabelOrderField];
/** Ordering options for project connections. */
export type ProjectOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order projects by. */
  field: ProjectOrderField;
};

/** Properties by which project connections can be ordered. */
export const ProjectOrderField = {
  /** Order projects by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order projects by unique identifier. */
  ID: "ID",
  /** Order projects by `name`. */
  NAME: "NAME",
  /** Order projects by `priority`. */
  PRIORITY: "PRIORITY",
  /** Order projects by `updated_at`. */
  UPDATED_AT: "UPDATED_AT",
} as const;

export type ProjectOrderField =
  (typeof ProjectOrderField)[keyof typeof ProjectOrderField];
/** A named, workspace-scoped stage in a project’s lifecycle. Each stage belongs to a lifecycle category and has a customizable name, color, and order. */
export type ProjectStatus = {
  __typename?: "ProjectStatus";
  /** When the project status was archived, in UTC. Null while the project status is active. */
  archivedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The display color of the project status as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. */
  color: Scalars["String"]["output"];
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Optional explanation of when to use this project status. Null if none is set. */
  description?: Maybe<Scalars["String"]["output"]>;
  /** The resource's unique UUIDv7 identifier, stable across updates and renames. */
  id: Scalars["ID"]["output"];
  /** Whether projects may remain in this status without a planned end. */
  indefinite: Scalars["Boolean"]["output"];
  /** The human-readable name of the project status, case-insensitively unique within the workspace. */
  name: Scalars["String"]["output"];
  /** Lexicographical display position within the lifecycle category, with lower values first. */
  position: Scalars["String"]["output"];
  /** The immutable lifecycle category of this status. */
  type: ProjectStatusType;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of workspace project statuses and pagination metadata. */
export type ProjectStatusConnection = {
  __typename?: "ProjectStatusConnection";
  /** A list of edges. */
  edges: Array<ProjectStatusEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one ProjectStatus and a cursor during pagination. */
export type ProjectStatusEdge = {
  __typename?: "ProjectStatusEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of ProjectStatusEdge. */
  node: ProjectStatus;
};

/** Ordering options for project status connections. */
export type ProjectStatusOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order project statuses by. */
  field: ProjectStatusOrderField;
};

/** Properties by which project status connections can be ordered. */
export const ProjectStatusOrderField = {
  /** Order project statuses by unique identifier. */
  ID: "ID",
  /** Order project statuses by `position`. */
  POSITION: "POSITION",
} as const;

export type ProjectStatusOrderField =
  (typeof ProjectStatusOrderField)[keyof typeof ProjectStatusOrderField];
/** The lifecycle category of a project status. */
export const ProjectStatusType = {
  /** Work being considered for future planning. */
  BACKLOG: "BACKLOG",
  /** Work that will not be completed. */
  CANCELED: "CANCELED",
  /** Work that has been finished. */
  COMPLETED: "COMPLETED",
  /** Work planned but not yet started. */
  PLANNED: "PLANNED",
  /** Work in progress. */
  STARTED: "STARTED",
} as const;

export type ProjectStatusType =
  (typeof ProjectStatusType)[keyof typeof ProjectStatusType];
export type Query = {
  __typename?: "Query";
  /** Finds one of the current caller’s AI assistant conversations by UUID, or returns null if not found. */
  agentConversation?: Maybe<AgentConversation>;
  /** Lists the current caller’s AI assistant conversations in the active workspace, ordered by `updatedAt` descending by default. */
  agentConversations: AgentConversationConnection;
  /** Finds an AI assistant skill visible to the current caller by UUID, or returns null if it does not exist. */
  agentSkill?: Maybe<AgentSkill>;
  /** Lists AI assistant skills visible to the current caller in the workspace (both workspace-shared skills and the caller’s personal skills), ordered by `name` ascending by default. */
  agentSkills: AgentSkillConnection;
  /** Finds a comment in the current workspace by UUID, or returns null if it does not exist. */
  comment?: Maybe<Comment>;
  /** Returns the effective CASL authorization rules evaluated for the current caller and active workspace context. */
  currentAbilityRules: Array<AuthAbilityRuleType>;
  /** Returns the session authenticating the current request, or null when authenticated via an API key or unauthenticated. */
  currentSession?: Maybe<Session>;
  /** Returns the user authenticated on the current request, or null for anonymous and non-user credentials. */
  currentUser?: Maybe<User>;
  /** Returns the selected workspace when the current caller has authenticated access to it, or null otherwise. */
  currentWorkspace?: Maybe<Workspace>;
  /** Returns the `WorkspaceMember` representing the current caller in the selected workspace, or null if none is active. */
  currentWorkspaceMember?: Maybe<WorkspaceMember>;
  /** Finds an active custom field definition in the current workspace by UUID, or returns null if not found. */
  customFieldDefinition?: Maybe<CustomFieldDefinition>;
  /** Lists active custom field definitions configured in the current workspace for the specified `ownerType`. */
  customFieldDefinitions: CustomFieldDefinitionConnection;
  /** Finds an issue in the current workspace by UUID, including archived or recoverable trashed issues. Fails with `NOT_FOUND` if the issue does not exist. */
  issue: Issue;
  /** Lists issues in the current workspace with cursor pagination, sorting, and filtering. Archived and trashed issues are excluded unless `includeArchived` or `includeTrashed` is true. */
  issues: IssueConnection;
  /** Counts issues in the current workspace matching the supplied filter and lifecycle visibility flags. */
  issuesCount: Count;
  /** Finds an issue label in the current workspace by UUID, or returns null if it does not exist. */
  label?: Maybe<IssueLabel>;
  /** Lists issue labels in the current workspace, ordered by `name` ascending by default. */
  labels: IssueLabelConnection;
  /** Lists supported workspace OAuth scopes and their protocol values. */
  oauthScopes: Array<OAuthScopeOption>;
  /** Returns the configured minimum and maximum password length policy without requiring authentication. */
  passwordPolicy: PasswordPolicy;
  /** Finds any workspace across the platform by UUID, or returns null if not found. Requires platform `workspace:read-any` permission. */
  platformWorkspace?: Maybe<Workspace>;
  /** Finds a project in the current workspace by UUID, including archived or recoverable trashed projects. Returns null if not found or if its 30-day trash retention period has expired. */
  project?: Maybe<Project>;
  /** Finds a project label in the current workspace by UUID, or returns null if it does not exist. */
  projectLabel?: Maybe<ProjectLabel>;
  /** Lists project labels in the current workspace, ordered by `name` ascending by default. */
  projectLabels: ProjectLabelConnection;
  /** Lists projects in the current workspace, ordered by `name` ascending by default. Archived and trashed projects are excluded unless `includeArchived` or `includeTrashed` is true. */
  projects: ProjectConnection;
  /** Counts projects in the current workspace matching the supplied filter and lifecycle visibility flags. */
  projectsCount: Count;
  /** Returns the workspace targeted by the current request header or subdomain, regardless of caller membership, or null if none is selected. */
  selectedWorkspace?: Maybe<Workspace>;
  /** Lists external social and OpenID Connect identity providers enabled on this server. */
  socialProviders: Array<AuthSocialProviderType>;
  /** Finds a platform system account by UUID, or returns null if not found. */
  systemAccount?: Maybe<SystemAccount>;
  /** Lists platform permissions configurable on system accounts and whether the caller can grant each one. */
  systemAccountPermissions: Array<SystemAccountPermissionOption>;
  /** Lists platform system accounts with cursor pagination, sorting, and filtering. */
  systemAccounts: SystemAccountConnection;
  /** Finds public metadata for a system-account API key by UUID, or returns null if not found. */
  systemApiKey?: Maybe<SystemApiKey>;
  /** Lists permission options available when creating or editing a system-account API key. */
  systemApiKeyPermissions: Array<SystemApiKeyPermissionOption>;
  /** Lists system-account API keys across platform system accounts, with secret key hashes omitted. */
  systemApiKeys: SystemApiKeyConnection;
  /** Finds a platform user account by UUID, or returns null if not found or inaccessible. */
  user?: Maybe<User>;
  /** Lists permission options available for personal API keys owned by the current authenticated user. */
  userApiKeyPermissions: Array<UserApiKeyPermissionOption>;
  /** Lists configured platform user permissions and whether the current caller can grant each permission. */
  userPermissions: Array<UserPermissionOption>;
  /** Lists configured platform user roles and whether the current caller can assign each role. */
  userRoles: Array<UserRoleOption>;
  /** Lists platform user accounts visible to the caller, with cursor pagination, sorting, and filtering. */
  users: UserConnection;
  /** Counts platform user accounts matching the supplied search and filter criteria. */
  usersCount: Count;
  /** Finds a workspace accessible to the current user by either `id` or `slug` (provide exactly one), or returns null if not found. */
  workspace?: Maybe<Workspace>;
  /** Lists permission options available for workspace API keys in the selected workspace. */
  workspaceApiKeyPermissions: Array<WorkspaceApiKeyPermissionOption>;
  /** Lists workspace API keys across members of the selected workspace, with secret key hashes omitted. */
  workspaceApiKeys: WorkspaceApiKeyConnection;
  /** Look up a visible workspace view by ID. */
  workspaceCustomView?: Maybe<WorkspaceCustomView>;
  /** List visible workspace views for a resource. */
  workspaceCustomViews: WorkspaceCustomViewConnection;
  /** Checks whether a URL slug is already claimed by an existing workspace. */
  workspaceExists: Scalars["Boolean"]["output"];
  /** Finds a workspace invitation visible to the caller by UUID, or returns null if not found. */
  workspaceInvitation?: Maybe<WorkspaceInvitation>;
  /** Finds a workspace member in the selected workspace by UUID, or returns null if not found. */
  workspaceMember?: Maybe<WorkspaceMember>;
  /** Lists configured workspace permissions and whether the current caller can grant each permission. */
  workspacePermissions: Array<WorkspacePermissionOption>;
  /** Lists configured workspace roles and whether the current caller can assign each role. */
  workspaceRoles: Array<WorkspaceRoleOption>;
  /** Lists all workspaces across the platform. Requires platform `workspace:read-any` permission. */
  workspaces: WorkspaceConnection;
  /** Counts workspaces across the platform matching the supplied filters. Requires platform `workspace:read-any` permission. */
  workspacesCount: Count;
};

export type QueryAgentConversationArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryAgentConversationsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["AgentConversationFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<AgentConversationOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryAgentSkillArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryAgentSkillsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["AgentSkillFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<AgentSkillOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryCommentArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryCustomFieldDefinitionArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryCustomFieldDefinitionsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["CustomFieldDefinitionFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<CustomFieldDefinitionOrder>;
  ownerType: CustomFieldOwnerType;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryIssueArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryIssuesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryIssuesCountArgs = {
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryLabelArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryLabelsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["IssueLabelFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueLabelOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryPlatformWorkspaceArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryProjectArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryProjectLabelArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryProjectLabelsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["ProjectLabelFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<ProjectLabelOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryProjectsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["ProjectFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<ProjectOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryProjectsCountArgs = {
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["ProjectFilter"]["input"]>;
  includeArchived?: Scalars["Boolean"]["input"];
  includeTrashed?: Scalars["Boolean"]["input"];
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QuerySystemAccountArgs = {
  id: Scalars["ID"]["input"];
};

export type QuerySystemAccountsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["SystemAccountFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<SystemAccountOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QuerySystemApiKeyArgs = {
  id: Scalars["ID"]["input"];
};

export type QuerySystemApiKeyPermissionsArgs = {
  apiKeyId?: InputMaybe<Scalars["ID"]["input"]>;
  systemAccountId?: InputMaybe<Scalars["ID"]["input"]>;
};

export type QuerySystemApiKeysArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["SystemApiKeyFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<SystemApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryUserArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryUsersArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["UserFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<UserOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryUsersCountArgs = {
  filter?: InputMaybe<Scalars["UserFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryWorkspaceArgs = {
  id?: InputMaybe<Scalars["ID"]["input"]>;
  slug?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryWorkspaceApiKeysArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceApiKeyFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryWorkspaceCustomViewArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryWorkspaceCustomViewsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceCustomViewFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceCustomViewOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  resourceType: WorkspaceCustomViewResourceType;
};

export type QueryWorkspaceExistsArgs = {
  slug: Scalars["String"]["input"];
};

export type QueryWorkspaceInvitationArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryWorkspaceMemberArgs = {
  id: Scalars["ID"]["input"];
};

export type QueryWorkspacesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

export type QueryWorkspacesCountArgs = {
  filter?: InputMaybe<Scalars["WorkspaceFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** Payload returned after declining a pending workspace invitation. */
export type RejectWorkspaceInvitationPayload = {
  __typename?: "RejectWorkspaceInvitationPayload";
  /** UUID of the rejected workspace invitation. */
  id: Scalars["ID"]["output"];
};

/** Payload returned after removing a member from a workspace. */
export type RemoveWorkspaceMemberPayload = {
  __typename?: "RemoveWorkspaceMemberPayload";
  /** UUID of the removed workspace member. */
  id: Scalars["ID"]["output"];
};

/** An authenticated browser or client session associated with a user account. */
export type Session = {
  __typename?: "Session";
  /** When the session was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Whether this session record is the session authenticating the current request. */
  current: Scalars["Boolean"]["output"];
  /** When the session expires and stops authenticating requests, in UTC. */
  expiresAt: Scalars["DateTime"]["output"];
  /** The session's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** The platform administrator user who started this impersonation session, or null for normal sessions or when unreadable. */
  impersonatedBy?: Maybe<User>;
  /** UUID of the platform administrator who created this impersonation session, or null for normal sessions. */
  impersonatedById?: Maybe<Scalars["ID"]["output"]>;
  /** IP address of the client that created or last refreshed this session, or null if unavailable. */
  ipAddress?: Maybe<Scalars["String"]["output"]>;
  /** When the session was last refreshed or updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** HTTP `User-Agent` string of the client that created or last refreshed this session, or null if unavailable. */
  userAgent?: Maybe<Scalars["String"]["output"]>;
};

/** A paginated connection of active user sessions and pagination metadata. */
export type SessionConnection = {
  __typename?: "SessionConnection";
  /** A list of edges. */
  edges: Array<SessionEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one Session and a cursor during pagination. */
export type SessionEdge = {
  __typename?: "SessionEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of SessionEdge. */
  node: Session;
};

/** Ordering options for session connections. */
export type SessionOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order sessions by. */
  field: SessionOrderField;
};

/** Properties by which session connections can be ordered. */
export const SessionOrderField = {
  /** Order sessions by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order sessions by unique identifier. */
  ID: "ID",
} as const;

export type SessionOrderField =
  (typeof SessionOrderField)[keyof typeof SessionOrderField];
/** The complete set of workspace labels to assign to an active issue, replacing any previously assigned labels. */
export type SetIssueLabelsInput = {
  /** The UUID of the active issue whose labels will be replaced. */
  issueId: Scalars["ID"]["input"];
  /** UUIDs of workspace labels to assign to the issue (up to 100; duplicates are ignored, and an empty list removes all labels). */
  labelIds: Array<Scalars["String"]["input"]>;
};

/** The complete set of workspace labels to assign to an active project, replacing any previously assigned labels. */
export type SetProjectLabelsInput = {
  /** UUIDs of workspace labels to assign to the project (up to 100; duplicates are ignored, and an empty list removes all labels). */
  labelIds: Array<Scalars["String"]["input"]>;
  /** The UUID of the active project whose labels will be replaced. */
  projectId: Scalars["ID"]["input"];
};

/** Replacement password for administratively resetting a user's credential password. */
export type SetUserPasswordInput = {
  /** Replacement password meeting the active `passwordPolicy` length limits. */
  password: Scalars["String"]["input"];
};

/** Complete replacement list of explicit platform permissions for a user account. */
export type SetUserPermissionsInput = {
  /** Complete list of explicit platform permissions to store on the user (an empty list removes all direct grants). */
  permissions: Array<UserPermission>;
};

/** Payload returned after replacing explicit platform permissions on a user account. */
export type SetUserPermissionsPayload = {
  __typename?: "SetUserPermissionsPayload";
  /** UUID of the user account whose permissions were updated. */
  id: Scalars["ID"]["output"];
};

/** Complete replacement list of platform roles for a user account. */
export type SetUserRolesInput = {
  /** Complete list of platform roles to assign to the user. */
  roles: Array<UserRole>;
};

/** Payload returned after replacing platform roles on a user account. */
export type SetUserRolesPayload = {
  __typename?: "SetUserRolesPayload";
  /** UUID of the user account whose roles were updated. */
  id: Scalars["ID"]["output"];
};

/** Complete replacement list of explicit workspace permission overrides for a workspace member. */
export type SetWorkspaceMemberPermissionsInput = {
  /** Complete list of explicit workspace permissions to store on the member (an empty list removes all direct overrides). */
  permissions: Array<WorkspacePermission>;
};

/** Payload returned after replacing explicit workspace permissions on a member. */
export type SetWorkspaceMemberPermissionsPayload = {
  __typename?: "SetWorkspaceMemberPermissionsPayload";
  /** UUID of the workspace member whose permissions were updated. */
  id: Scalars["ID"]["output"];
};

/** Complete replacement list of workspace roles for a workspace member. */
export type SetWorkspaceMemberRolesInput = {
  /** Non-empty replacement list of workspace roles to assign to the member. */
  roles: Array<WorkspaceRole>;
};

/** Payload returned after replacing workspace roles on a member. */
export type SetWorkspaceMemberRolesPayload = {
  __typename?: "SetWorkspaceMemberRolesPayload";
  /** UUID of the workspace member whose roles were updated. */
  id: Scalars["ID"]["output"];
};

/** Created user identifier and optional session token returned after account registration. */
export type SignUpPayload = {
  __typename?: "SignUpPayload";
  /** UUID of the newly registered user account. */
  id: Scalars["ID"]["output"];
  /** Session token issued immediately upon sign-up, or null when email verification is required before signing in. */
  token?: Maybe<Scalars["String"]["output"]>;
};

/** A non-interactive platform system identity used for cross-tenant integrations and automation via `SystemApiKey` credentials. */
export type SystemAccount = {
  __typename?: "SystemAccount";
  /** API key permission options available within this system account's permission ceiling. */
  apiKeyPermissions: Array<SystemApiKeyPermissionOption>;
  /** API keys owned by this system account, including active and revoked keys. */
  apiKeys: SystemApiKeyConnection;
  /** When the system account was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** UUID of the platform administrator who created this system account, or null if deleted or unavailable. */
  createdById?: Maybe<Scalars["ID"]["output"]>;
  /** Whether this system account is enabled; when false, all of its API keys are rejected. */
  enabled: Scalars["Boolean"]["output"];
  /** The system account's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** Human-readable name of the integration or background system. */
  name: Scalars["String"]["output"];
  /** Explicit platform permission ceiling granted to this system account. */
  permissions: Array<SystemAccountPermission>;
  /** When the system account was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A non-interactive platform system identity used for cross-tenant integrations and automation via `SystemApiKey` credentials. */
export type SystemAccountApiKeysArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["SystemApiKeyFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<SystemApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of platform system accounts and pagination metadata. */
export type SystemAccountConnection = {
  __typename?: "SystemAccountConnection";
  /** A list of edges. */
  edges: Array<SystemAccountEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one SystemAccount and a cursor during pagination. */
export type SystemAccountEdge = {
  __typename?: "SystemAccountEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of SystemAccountEdge. */
  node: SystemAccount;
};

/** Ordering options for system account connections. */
export type SystemAccountOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order system accounts by. */
  field: SystemAccountOrderField;
};

/** Properties by which system account connections can be ordered. */
export const SystemAccountOrderField = {
  /** Order system accounts by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order system accounts by unique identifier. */
  ID: "ID",
} as const;

export type SystemAccountOrderField =
  (typeof SystemAccountOrderField)[keyof typeof SystemAccountOrderField];
/** Platform-level permissions that can be granted to non-interactive system accounts. */
export const SystemAccountPermission = {
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: "USER__DELETE",
  /** Allows reading platform user accounts and profiles. */
  USER__READ: "USER__READ",
  /** Allows updating platform user profile fields. */
  USER__UPDATE: "USER__UPDATE",
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: "WORKSPACE__DELETE_ANY",
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: "WORKSPACE__READ_ANY",
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: "WORKSPACE__UPDATE_ANY",
} as const;

export type SystemAccountPermission =
  (typeof SystemAccountPermission)[keyof typeof SystemAccountPermission];
/** A platform permission option available for system accounts, indicating whether the caller can grant it. */
export type SystemAccountPermissionOption = {
  __typename?: "SystemAccountPermissionOption";
  /** Whether this permission is selected by default when creating a system account. */
  default: Scalars["Boolean"]["output"];
  /** Whether the current caller holds sufficient privileges to grant this permission. */
  grantable: Scalars["Boolean"]["output"];
  /** Platform permission represented by this option. */
  permission: SystemAccountPermission;
};

/** Public metadata for a platform API key owned by a non-interactive `SystemAccount`, with secret key material omitted. */
export type SystemApiKey = {
  __typename?: "SystemApiKey";
  /** When the API key was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The platform administrator who created this API key, or null if deleted or unreadable. */
  createdBy?: Maybe<User>;
  /** When the API key expires and stops authenticating requests, in UTC. Null if the key does not expire. */
  expiresAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The API key's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** When the API key's metadata or permissions were last modified, in UTC. Null if unmodified since creation; unaffected by key usage. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The platform administrator who last modified this API key, or null if unmodified or unreadable. */
  lastModifiedBy?: Maybe<User>;
  /** When the API key was last used to authenticate a request, in UTC. Null if never used. */
  lastUsedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** Human-readable label identifying the API key. */
  name: Scalars["String"]["output"];
  /** Explicit platform permissions granted to this API key (an empty list grants no operations). */
  permissions: Array<SystemApiKeyPermission>;
  /** Public prefix prepended to the API key token (such as `nb_`), or null if none was configured. */
  prefix?: Maybe<Scalars["String"]["output"]>;
  /** When the API key was permanently revoked, in UTC. Null while active; revoked keys cannot be re-enabled. */
  revokedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The platform administrator who permanently revoked this API key, or null while active or if unreadable. */
  revokedBy?: Maybe<User>;
  /** Non-secret leading characters of the API key shown for identification, or null if unavailable. */
  start?: Maybe<Scalars["String"]["output"]>;
  /** The `SystemAccount` that owns this API key, or null if not readable by the caller. */
  systemAccount?: Maybe<SystemAccount>;
  /** When the API key record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of system-account API keys and pagination metadata. */
export type SystemApiKeyConnection = {
  __typename?: "SystemApiKeyConnection";
  /** A list of edges. */
  edges: Array<SystemApiKeyEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one SystemApiKey and a cursor during pagination. */
export type SystemApiKeyEdge = {
  __typename?: "SystemApiKeyEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of SystemApiKeyEdge. */
  node: SystemApiKey;
};

/** Ordering options for system api key connections. */
export type SystemApiKeyOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order system api keys by. */
  field: SystemApiKeyOrderField;
};

/** Properties by which system api key connections can be ordered. */
export const SystemApiKeyOrderField = {
  /** Order system api keys by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order system api keys by unique identifier. */
  ID: "ID",
  /** Order system api keys by `last_modified_at`. */
  LAST_MODIFIED_AT: "LAST_MODIFIED_AT",
  /** Order system api keys by `last_used_at`. */
  LAST_USED_AT: "LAST_USED_AT",
  /** Order system api keys by `revoked_at`. */
  REVOKED_AT: "REVOKED_AT",
} as const;

export type SystemApiKeyOrderField =
  (typeof SystemApiKeyOrderField)[keyof typeof SystemApiKeyOrderField];
/** Platform-level permissions that can be scoped onto a system-account API key. */
export const SystemApiKeyPermission = {
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: "USER__DELETE",
  /** Allows reading platform user accounts and profiles. */
  USER__READ: "USER__READ",
  /** Allows updating platform user profile fields. */
  USER__UPDATE: "USER__UPDATE",
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: "WORKSPACE__DELETE_ANY",
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: "WORKSPACE__READ_ANY",
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: "WORKSPACE__UPDATE_ANY",
} as const;

export type SystemApiKeyPermission =
  (typeof SystemApiKeyPermission)[keyof typeof SystemApiKeyPermission];
/** A platform permission option available for system-account API keys, bounded by the caller and owning system account. */
export type SystemApiKeyPermissionOption = {
  __typename?: "SystemApiKeyPermissionOption";
  /** Whether newly created system API keys select this permission by default. */
  default: Scalars["Boolean"]["output"];
  /** Whether the current caller and target system account permit granting this permission. */
  grantable: Scalars["Boolean"]["output"];
  /** System API key permission represented by this option. */
  permission: SystemApiKeyPermission;
};

/** Presigned multipart `POST` upload instructions and staged resource URL for uploading a temporary file directly to object storage. */
export type TemporaryFileUpload = {
  __typename?: "TemporaryFileUpload";
  /** Multipart form fields that must precede the file payload in the `POST` upload request. */
  fields: Array<TemporaryFileUploadField>;
  /** Temporary presigned `GET` URL referencing the staged upload; pass as `originalSource` to `createUserFile` or `createWorkspaceFile`. */
  resourceUrl: Scalars["String"]["output"];
  /** Destination URL to which the multipart `POST` upload request must be sent. */
  url: Scalars["String"]["output"];
};

/** A single key-value form field that must be included in a presigned multipart `POST` upload request. */
export type TemporaryFileUploadField = {
  __typename?: "TemporaryFileUploadField";
  /** Form field name required by the object-storage upload policy. */
  name: Scalars["String"]["output"];
  /** Form field value required by the object-storage upload policy. */
  value: Scalars["String"]["output"];
};

/** File name, byte size, and MIME type for requesting a presigned temporary upload target. */
export type TemporaryFileUploadInput = {
  /** Exact file size in bytes to authorize for upload. */
  fileSize: Scalars["Int"]["input"];
  /** MIME media type of the file to upload (such as `image/png` or `application/pdf`). */
  mimeType: Scalars["String"]["input"];
  /** Original file name including extension. */
  name: Scalars["String"]["input"];
};

/** Payload returned after lifting a ban on a platform user account. */
export type UnbanUserPayload = {
  __typename?: "UnbanUserPayload";
  /** UUID of the unbanned user account. */
  id: Scalars["ID"]["output"];
};

/** The changes to apply to an existing AI assistant skill. Omitted fields keep their current values. */
export type UpdateAgentSkillInput = {
  /** Concise summary describing what the skill does and when the AI assistant should use it. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** Non-empty Markdown instructions for the AI assistant, up to 20,000 characters. */
  instructions?: InputMaybe<Scalars["String"]["input"]>;
  /** Kebab-case identifier slug matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique within its personal or workspace-shared scope. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Updated visibility scope: `true` converts the skill to workspace-shared (requires workspace update permission), `false` converts it to a personal skill owned by the current member, and omitting it keeps the current scope. */
  shared?: InputMaybe<Scalars["Boolean"]["input"]>;
  /** Human-readable display title of the skill, trimmed and between 1 and 240 characters. */
  title?: InputMaybe<Scalars["String"]["input"]>;
};

/** The replacement Markdown body for an existing comment. Omit `body` to keep the current content. */
export type UpdateCommentInput = {
  /** The comment message in Markdown, non-empty and up to 100,000 characters. */
  body?: InputMaybe<Scalars["String"]["input"]>;
};

/** The changes to apply to an existing custom field definition. Omit a field to keep its current value; the definition's `ownerType` and `type` cannot be changed. */
export type UpdateCustomFieldDefinitionInput = {
  /** Replacement help text for the custom field, or null to clear it. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** UUID of the custom field definition to update. */
  id: Scalars["ID"]["input"];
  /** Replacement snake_case field key matching `^[a-z][a-z0-9_]{0,63}$`. */
  key?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement human-readable display name. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement lexicographical sort key for ordering this definition, or null to clear. */
  position?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement workspace roles permitted to read this custom field, or null to allow all workspace roles. */
  readRoles?: InputMaybe<Array<WorkspaceRole>>;
  /** Replacement JSON validation constraints object, or null to reset validation rules. */
  validations?: InputMaybe<Scalars["JSONObject"]["input"]>;
  /** Replacement workspace roles permitted to write this custom field (must be a subset of `readRoles`), or null to allow all workspace roles. */
  writeRoles?: InputMaybe<Array<WorkspaceRole>>;
};

/** The changes to apply to an existing active issue. Omit a field to keep its current value; pass null on nullable associations or attributes (`description`, `projectId`, `parentId`, `assigneeId`, `dueDate`, `estimate`, `priority`) to clear them. */
export type UpdateIssueInput = {
  /** The UUID of an active user workspace member assigned to the issue, or null if unassigned. */
  assigneeId?: InputMaybe<Scalars["ID"]["input"]>;
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: InputMaybe<Array<CustomFieldValueInput>>;
  /** The issue description in Markdown, up to 100,000 characters. Pass null to clear the description. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The issue due date in YYYY-MM-DD format. Pass null to clear it. */
  dueDate?: InputMaybe<Scalars["Date"]["input"]>;
  /** Estimated effort in positive integer points from 1 to 100, or null to leave unestimated. */
  estimate?: InputMaybe<Scalars["Int"]["input"]>;
  /** The UUID of an active parent issue in the workspace to make this a sub-issue, or null for a top-level issue. */
  parentId?: InputMaybe<Scalars["ID"]["input"]>;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: InputMaybe<Scalars["Int"]["input"]>;
  /** The UUID of an active project in the workspace to associate the issue with, or null for no project. */
  projectId?: InputMaybe<Scalars["ID"]["input"]>;
  /** The UUID of the issue status for the issue. */
  statusId?: InputMaybe<Scalars["ID"]["input"]>;
  /** The issue title, trimmed and between 1 and 240 characters. */
  title?: InputMaybe<Scalars["String"]["input"]>;
};

/** Changes to an existing issue relation’s type or endpoints. Omitted fields keep their current values, and the resulting source and target issues must remain distinct and active. */
export type UpdateIssueRelationInput = {
  /** UUID of the source issue. For `BLOCKS`, this issue blocks `relatedIssueId`; for `DUPLICATE`, this is the duplicate issue. */
  issueId?: InputMaybe<Scalars["ID"]["input"]>;
  /** UUID of the target issue. Must differ from `issueId`. For `BLOCKS`, this issue is blocked by `issueId`; for `DUPLICATE`, this is the canonical original issue. */
  relatedIssueId?: InputMaybe<Scalars["ID"]["input"]>;
  /** How `issueId` relates to `relatedIssueId`: `BLOCKS`, `DUPLICATE`, or `RELATED`. */
  type?: InputMaybe<IssueRelationType>;
};

/** The changes to apply to an existing issue status. Omitted fields keep their current values; the status’s `type` cannot be changed. */
export type UpdateIssueStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional description of when to use this issue status, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The human-readable name of the issue status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name?: InputMaybe<Scalars["String"]["input"]>;
};

/** The changes to apply to an existing workspace issue label. Omit a field to keep its current value; pass null on `description` to clear it. */
export type UpdateLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name?: InputMaybe<Scalars["String"]["input"]>;
};

/** The changes to apply to an active project. Omit a field to keep its current value; pass null on `description`, `startDate`, `targetDate`, or `priority` to clear it. */
export type UpdateProjectInput = {
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: InputMaybe<Array<CustomFieldValueInput>>;
  /** Optional summary of the project, trimmed and up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The project name, trimmed and between 1 and 120 characters. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: InputMaybe<Scalars["Int"]["input"]>;
  /** The planned start date in YYYY-MM-DD format. Pass null to clear it. */
  startDate?: InputMaybe<Scalars["Date"]["input"]>;
  /** UUID of an active project status in this workspace. On creation, omission uses the first active backlog status. */
  statusId?: InputMaybe<Scalars["ID"]["input"]>;
  /** The target completion date in YYYY-MM-DD format. Pass null to clear it. */
  targetDate?: InputMaybe<Scalars["Date"]["input"]>;
};

/** The changes to apply to an existing workspace project label. Omit a field to keep its current value; pass null on `description` to clear it. */
export type UpdateProjectLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name?: InputMaybe<Scalars["String"]["input"]>;
};

/** The changes to apply to an existing project status. Omitted fields keep their current values; the status’s `type` cannot be changed. */
export type UpdateProjectStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: InputMaybe<Scalars["String"]["input"]>;
  /** Optional description of when to use this project status, up to 5,000 characters. Pass null to clear. */
  description?: InputMaybe<Scalars["String"]["input"]>;
  /** Whether projects may remain in this status without a planned end. Defaults to false on creation. */
  indefinite?: InputMaybe<Scalars["Boolean"]["input"]>;
  /** The human-readable name of the project status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name?: InputMaybe<Scalars["String"]["input"]>;
};

/** Changes to apply to an existing platform system account. Omit a field to keep its current value. */
export type UpdateSystemAccountInput = {
  /** Whether API keys owned by this system account are allowed to authenticate (`false` disables all its keys immediately). */
  enabled?: InputMaybe<Scalars["Boolean"]["input"]>;
  /** Replacement human-readable name for the system account. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement platform permission ceiling for this system account. Pass null or an empty list to remove all grants. */
  permissions?: InputMaybe<Array<SystemAccountPermission>>;
};

/** Changes to apply to an active system-account API key. Omit a field to keep its current value. */
export type UpdateSystemApiKeyInput = {
  /** Replacement UTC expiration timestamp, or null to remove expiration. */
  expiresAt?: InputMaybe<Scalars["DateTime"]["input"]>;
  /** Replacement display name for the API key. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement explicit platform permissions for this API key. Pass null or an empty list to remove all permissions. */
  permissions?: InputMaybe<Array<SystemApiKeyPermission>>;
};

/** Changes to apply to an active personal API key. Omit a field to keep its current value. */
export type UpdateUserApiKeyInput = {
  /** Replacement UTC expiration timestamp, or null to remove expiration. */
  expiresAt?: InputMaybe<Scalars["DateTime"]["input"]>;
  /** Replacement display name for the API key. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement scoped permissions for this API key, or null to inherit all allowed permissions of the owning user. */
  permissions?: InputMaybe<Array<UserApiKeyPermission>>;
};

/** Profile and email fields an administrator can update on a user account. Omit a field to keep its current value. */
export type UpdateUserInput = {
  /** Replacement primary email address for the user. */
  email?: InputMaybe<Scalars["String"]["input"]>;
  /** Whether the user's email address is marked as verified. */
  emailVerified?: InputMaybe<Scalars["Boolean"]["input"]>;
  /** Replacement avatar image URL, or null to clear it. */
  image?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement display name for the user. */
  name?: InputMaybe<Scalars["String"]["input"]>;
};

/** Payload returned after administratively updating a platform user account. */
export type UpdateUserPayload = {
  __typename?: "UpdateUserPayload";
  /** UUID of the updated user account. */
  id: Scalars["ID"]["output"];
};

/** Changes to apply to an active workspace API key. Omit a field to keep its current value. */
export type UpdateWorkspaceApiKeyInput = {
  /** Replacement UTC expiration timestamp, or null to remove expiration. */
  expiresAt?: InputMaybe<Scalars["DateTime"]["input"]>;
  /** Replacement display name for the API key. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement scoped workspace permissions for this API key, or null to inherit all allowed permissions of the owning member. */
  permissions?: InputMaybe<Array<WorkspaceApiKeyPermission>>;
};

/** Changes to a workspace view. Provide a definition to replace the complete configuration. */
export type UpdateWorkspaceCustomViewInput = {
  /** Replacement list configuration. */
  definition?: InputMaybe<CustomViewDefinitionInput>;
  /** ID of the view to change. */
  id: Scalars["ID"]["input"];
  /** Replacement display name. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Share the view with authorized members of this workspace. */
  shared?: InputMaybe<Scalars["Boolean"]["input"]>;
};

/** The metadata changes to apply to a workspace-owned file. Omit a field to keep its current value. */
export type UpdateWorkspaceFileInput = {
  /** Optional accessibility alternative text up to 1,000 characters. Pass null to clear. */
  alt?: InputMaybe<Scalars["String"]["input"]>;
  /** Display file name including extension. Defaults to the name from `originalSource` on creation, or keeps the current name when omitted on update. */
  filename?: InputMaybe<Scalars["String"]["input"]>;
};

/** Replacement display name or URL slug for an existing workspace. Omit a field to keep its current value. */
export type UpdateWorkspaceInput = {
  /** Replacement ISO 639-1 language code for the workspace. */
  language?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement display name for the workspace. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement unique URL-safe slug for the workspace. */
  slug?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement IANA time zone for the workspace. */
  timezone?: InputMaybe<Scalars["String"]["input"]>;
};

/** Workspace-scoped display name, contact email, or lifecycle status changes for an existing workspace member. Omit a field to keep its current value. */
export type UpdateWorkspaceMemberInput = {
  /** Replacement contact email shared inside this workspace (independent of login email), or null to clear it. */
  email?: InputMaybe<Scalars["String"]["input"]>;
  /** Replacement display name inside this workspace; does not modify the global user profile. */
  name?: InputMaybe<Scalars["String"]["input"]>;
  /** Updated lifecycle status (`ACTIVE` or `DISABLED`). */
  status?: InputMaybe<WorkspaceMemberStatus>;
};

/** Payload returned after updating a workspace member's profile or status. */
export type UpdateWorkspaceMemberPayload = {
  __typename?: "UpdateWorkspaceMemberPayload";
  /** UUID of the updated workspace member. */
  id: Scalars["ID"]["output"];
};

/** Payload returned after updating a workspace's name or URL slug. */
export type UpdateWorkspacePayload = {
  __typename?: "UpdateWorkspacePayload";
  /** UUID of the updated workspace. */
  id: Scalars["ID"]["output"];
};

/** An authenticated person or application user account on the platform. */
export type User = {
  __typename?: "User";
  /** Authentication provider accounts linked to this user, with secret tokens omitted. */
  accounts: AccountConnection;
  /** Finds a personal API key owned by this user by UUID, or returns null if not found. */
  apiKey?: Maybe<UserApiKey>;
  /** Personal API keys owned by this user, including active and revoked keys. */
  apiKeys: UserApiKeyConnection;
  /** When the current ban automatically expires, in UTC. Null if the user is not banned or if the ban is permanent. */
  banExpiresAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** Administrative reason recorded for the active ban, or null when not banned or no reason was provided. */
  banReason?: Maybe<Scalars["String"]["output"]>;
  /** Whether the user account is currently banned from signing in. */
  banned: Scalars["Boolean"]["output"];
  /** When the user account was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The user's unique primary email address. */
  email: Scalars["String"]["output"];
  /** Whether the user's email address has been verified. */
  emailVerified: Scalars["Boolean"]["output"];
  /** The user's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** URL of the user's avatar image, or null if unset. */
  image?: Maybe<Scalars["String"]["output"]>;
  /** Pending workspace invitations addressed to this user's primary email. */
  invitations: WorkspaceInvitationConnection;
  /** The user's preferred ISO 639-1 language code. Defaults to en. */
  language: Scalars["String"]["output"];
  /** The user's display name. */
  name: Scalars["String"]["output"];
  /** Explicit platform permission grants stored on this user account. */
  permissions: Array<UserPermission>;
  /** Platform roles assigned to this user account. */
  roles: Array<UserRole>;
  /** Active sessions belonging to this user account. */
  sessions: SessionConnection;
  /** The user's preferred IANA time zone. Defaults to UTC. */
  timezone: Scalars["String"]["output"];
  /** When the user account was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** Workspaces in which this user holds an active membership. */
  workspaces: WorkspaceConnection;
};

/** An authenticated person or application user account on the platform. */
export type UserAccountsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["AccountFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<AccountOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An authenticated person or application user account on the platform. */
export type UserApiKeyArgs = {
  id: Scalars["ID"]["input"];
};

/** An authenticated person or application user account on the platform. */
export type UserApiKeysArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["UserApiKeyFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<UserApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An authenticated person or application user account on the platform. */
export type UserInvitationsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceInvitationFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceInvitationOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An authenticated person or application user account on the platform. */
export type UserSessionsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["SessionFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<SessionOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An authenticated person or application user account on the platform. */
export type UserWorkspacesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** Public metadata for a personal API key owned by a `User` account, with secret key material omitted. */
export type UserApiKey = {
  __typename?: "UserApiKey";
  /** When the API key was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The user who created this API key, or null if deleted or unreadable. */
  createdBy?: Maybe<User>;
  /** When the API key expires and stops authenticating requests, in UTC. Null if the key does not expire. */
  expiresAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The API key's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** When the API key's metadata or permissions were last modified, in UTC. Null if unmodified since creation; unaffected by key usage. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The user who last modified this API key, or null if unmodified or unreadable. */
  lastModifiedBy?: Maybe<User>;
  /** When the API key was last used to authenticate a request, in UTC. Null if never used. */
  lastUsedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** Human-readable label identifying the API key. */
  name: Scalars["String"]["output"];
  /** Scoped permissions granted to this personal API key (an empty list inherits the owner's allowed permissions). */
  permissions: Array<UserApiKeyPermission>;
  /** Public prefix prepended to the API key token (such as `nb_`), or null if none was configured. */
  prefix?: Maybe<Scalars["String"]["output"]>;
  /** When the API key was permanently revoked, in UTC. Null while active; revoked keys cannot be re-enabled. */
  revokedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The user who permanently revoked this API key, or null while active or if unreadable. */
  revokedBy?: Maybe<User>;
  /** Non-secret leading characters of the API key shown for identification, or null if unavailable. */
  start?: Maybe<Scalars["String"]["output"]>;
  /** When the API key record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** The `User` account that owns this personal API key, or null if unreadable. */
  user?: Maybe<User>;
};

/** A paginated connection of user-owned API keys and pagination metadata. */
export type UserApiKeyConnection = {
  __typename?: "UserApiKeyConnection";
  /** A list of edges. */
  edges: Array<UserApiKeyEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one UserApiKey and a cursor during pagination. */
export type UserApiKeyEdge = {
  __typename?: "UserApiKeyEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of UserApiKeyEdge. */
  node: UserApiKey;
};

/** Ordering options for user api key connections. */
export type UserApiKeyOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order user api keys by. */
  field: UserApiKeyOrderField;
};

/** Properties by which user api key connections can be ordered. */
export const UserApiKeyOrderField = {
  /** Order user api keys by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order user api keys by unique identifier. */
  ID: "ID",
  /** Order user api keys by `last_modified_at`. */
  LAST_MODIFIED_AT: "LAST_MODIFIED_AT",
  /** Order user api keys by `last_used_at`. */
  LAST_USED_AT: "LAST_USED_AT",
  /** Order user api keys by `revoked_at`. */
  REVOKED_AT: "REVOKED_AT",
} as const;

export type UserApiKeyOrderField =
  (typeof UserApiKeyOrderField)[keyof typeof UserApiKeyOrderField];
/** Platform and workspace permissions that can be scoped onto a user-owned API key. */
export const UserApiKeyPermission = {
  /** Grants the `issue:manage` permission. */
  ISSUE__MANAGE: "ISSUE__MANAGE",
  /** Grants the `project-management:read` permission. */
  PROJECT_MANAGEMENT__READ: "PROJECT_MANAGEMENT__READ",
  /** Grants the `project-management:write` permission. */
  PROJECT_MANAGEMENT__WRITE: "PROJECT_MANAGEMENT__WRITE",
  /** Grants the `project:manage` permission. */
  PROJECT__MANAGE: "PROJECT__MANAGE",
  /** Allows listing and inspecting user sessions. */
  SESSION__READ: "SESSION__READ",
  /** Allows revoking active sessions belonging to other users. */
  SESSION__REVOKE: "SESSION__REVOKE",
  /** Allows listing and reading system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__READ: "SYSTEM_ACCOUNT_API_KEY__READ",
  /** Allows creating, updating, and revoking system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__WRITE: "SYSTEM_ACCOUNT_API_KEY__WRITE",
  /** Allows listing and reading platform system accounts. */
  SYSTEM_ACCOUNT__READ: "SYSTEM_ACCOUNT__READ",
  /** Allows creating, updating, and deleting platform system accounts. */
  SYSTEM_ACCOUNT__WRITE: "SYSTEM_ACCOUNT__WRITE",
  /** Allows listing and reading user-scoped API keys across users. */
  USER_API_KEY__READ: "USER_API_KEY__READ",
  /** Allows creating, updating, and revoking user-scoped API keys. */
  USER_API_KEY__WRITE: "USER_API_KEY__WRITE",
  /** Allows banning and unbanning platform user accounts. */
  USER__BAN: "USER__BAN",
  /** Allows creating new platform user accounts. */
  USER__CREATE: "USER__CREATE",
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: "USER__DELETE",
  /** Allows impersonating non-administrator user sessions. */
  USER__IMPERSONATE: "USER__IMPERSONATE",
  /** Allows impersonating administrator user sessions. */
  USER__IMPERSONATE_ADMIN: "USER__IMPERSONATE_ADMIN",
  /** Allows reading platform user accounts and profiles. */
  USER__READ: "USER__READ",
  /** Allows changing another user's email address and verification status. */
  USER__SET_EMAIL: "USER__SET_EMAIL",
  /** Allows setting or resetting another user's password. */
  USER__SET_PASSWORD: "USER__SET_PASSWORD",
  /** Allows granting and revoking explicit platform permissions on user accounts. */
  USER__SET_PERMISSIONS: "USER__SET_PERMISSIONS",
  /** Allows assigning and modifying platform roles on user accounts. */
  USER__SET_ROLES: "USER__SET_ROLES",
  /** Allows updating platform user profile fields. */
  USER__UPDATE: "USER__UPDATE",
  /** Allows listing and reading workspace-scoped API keys. */
  WORKSPACE_API_KEY__READ: "WORKSPACE_API_KEY__READ",
  /** Allows creating, updating, and revoking workspace-scoped API keys. */
  WORKSPACE_API_KEY__WRITE: "WORKSPACE_API_KEY__WRITE",
  /** Allows creating and canceling workspace member invitations. */
  WORKSPACE_MEMBER__INVITE: "WORKSPACE_MEMBER__INVITE",
  /** Allows listing and reading members in the current workspace. */
  WORKSPACE_MEMBER__READ: "WORKSPACE_MEMBER__READ",
  /** Allows granting and revoking explicit workspace permissions on members. */
  WORKSPACE_MEMBER__SET_PERMISSIONS: "WORKSPACE_MEMBER__SET_PERMISSIONS",
  /** Allows assigning and modifying workspace roles on members. */
  WORKSPACE_MEMBER__SET_ROLES: "WORKSPACE_MEMBER__SET_ROLES",
  /** Allows adding, updating, and removing members in the current workspace. */
  WORKSPACE_MEMBER__WRITE: "WORKSPACE_MEMBER__WRITE",
  /** Allows reading service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__READ: "WORKSPACE_SERVICE_ACCOUNT__READ",
  /** Allows creating, updating, and deleting service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__WRITE: "WORKSPACE_SERVICE_ACCOUNT__WRITE",
  /** Allows creating new workspaces. */
  WORKSPACE__CREATE: "WORKSPACE__CREATE",
  /** Allows permanently deleting the current workspace. */
  WORKSPACE__DELETE: "WORKSPACE__DELETE",
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: "WORKSPACE__DELETE_ANY",
  /** Allows reading the current workspace's profile and metadata. */
  WORKSPACE__READ: "WORKSPACE__READ",
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: "WORKSPACE__READ_ANY",
  /** Allows updating the current workspace's settings and configuration. */
  WORKSPACE__UPDATE: "WORKSPACE__UPDATE",
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: "WORKSPACE__UPDATE_ANY",
} as const;

export type UserApiKeyPermission =
  (typeof UserApiKeyPermission)[keyof typeof UserApiKeyPermission];
/** A permission option in the personal API-key catalog and whether the current user can grant it. */
export type UserApiKeyPermissionOption = {
  __typename?: "UserApiKeyPermissionOption";
  /** Whether configuration selects this permission by default for new personal API keys. */
  default: Scalars["Boolean"]["output"];
  /** Whether the current user is allowed to grant this permission on a personal API key. */
  grantable: Scalars["Boolean"]["output"];
  /** Personal API key permission represented by this option. */
  permission: UserApiKeyPermission;
};

/** A paginated connection of platform user accounts and pagination metadata. */
export type UserConnection = {
  __typename?: "UserConnection";
  /** A list of edges. */
  edges: Array<UserEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one User and a cursor during pagination. */
export type UserEdge = {
  __typename?: "UserEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of UserEdge. */
  node: User;
};

/** Ordering options for user connections. */
export type UserOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order users by. */
  field: UserOrderField;
};

/** Properties by which user connections can be ordered. */
export const UserOrderField = {
  /** Order users by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order users by unique identifier. */
  ID: "ID",
} as const;

export type UserOrderField =
  (typeof UserOrderField)[keyof typeof UserOrderField];
/** Platform-wide permissions that can be granted to user accounts via roles or explicit overrides. */
export const UserPermission = {
  /** Allows listing and inspecting user sessions. */
  SESSION__READ: "SESSION__READ",
  /** Allows revoking active sessions belonging to other users. */
  SESSION__REVOKE: "SESSION__REVOKE",
  /** Allows listing and reading system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__READ: "SYSTEM_ACCOUNT_API_KEY__READ",
  /** Allows creating, updating, and revoking system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__WRITE: "SYSTEM_ACCOUNT_API_KEY__WRITE",
  /** Allows listing and reading platform system accounts. */
  SYSTEM_ACCOUNT__READ: "SYSTEM_ACCOUNT__READ",
  /** Allows creating, updating, and deleting platform system accounts. */
  SYSTEM_ACCOUNT__WRITE: "SYSTEM_ACCOUNT__WRITE",
  /** Allows listing and reading user-scoped API keys across users. */
  USER_API_KEY__READ: "USER_API_KEY__READ",
  /** Allows creating, updating, and revoking user-scoped API keys. */
  USER_API_KEY__WRITE: "USER_API_KEY__WRITE",
  /** Allows banning and unbanning platform user accounts. */
  USER__BAN: "USER__BAN",
  /** Allows creating new platform user accounts. */
  USER__CREATE: "USER__CREATE",
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: "USER__DELETE",
  /** Allows impersonating non-administrator user sessions. */
  USER__IMPERSONATE: "USER__IMPERSONATE",
  /** Allows impersonating administrator user sessions. */
  USER__IMPERSONATE_ADMIN: "USER__IMPERSONATE_ADMIN",
  /** Allows reading platform user accounts and profiles. */
  USER__READ: "USER__READ",
  /** Allows changing another user's email address and verification status. */
  USER__SET_EMAIL: "USER__SET_EMAIL",
  /** Allows setting or resetting another user's password. */
  USER__SET_PASSWORD: "USER__SET_PASSWORD",
  /** Allows granting and revoking explicit platform permissions on user accounts. */
  USER__SET_PERMISSIONS: "USER__SET_PERMISSIONS",
  /** Allows assigning and modifying platform roles on user accounts. */
  USER__SET_ROLES: "USER__SET_ROLES",
  /** Allows updating platform user profile fields. */
  USER__UPDATE: "USER__UPDATE",
  /** Allows creating new workspaces. */
  WORKSPACE__CREATE: "WORKSPACE__CREATE",
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: "WORKSPACE__DELETE_ANY",
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: "WORKSPACE__READ_ANY",
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: "WORKSPACE__UPDATE_ANY",
} as const;

export type UserPermission =
  (typeof UserPermission)[keyof typeof UserPermission];
/** A configured platform user permission and whether the current caller is permitted to grant it. */
export type UserPermissionOption = {
  __typename?: "UserPermissionOption";
  /** Whether this permission falls within the current caller's own grant ceiling. */
  grantable: Scalars["Boolean"]["output"];
  /** Platform user permission represented by this option. */
  permission: UserPermission;
};

/** Platform-level roles assignable to user accounts. */
export const UserRole = {
  /** Platform administrator role with full user, session, workspace, and system-account management privileges. */
  ADMIN: "ADMIN",
  /** Standard authenticated user role permitted to manage own account and create workspaces. */
  USER: "USER",
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];
/** A configured platform user role and whether the current caller is permitted to assign it. */
export type UserRoleOption = {
  __typename?: "UserRoleOption";
  /** Whether this role falls within the current caller's own grant ceiling. */
  grantable: Scalars["Boolean"]["output"];
  /** Platform user role represented by this option. */
  role: UserRole;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type Workspace = {
  __typename?: "Workspace";
  /** Workspace-shared AI assistant skills available to all members of this workspace. */
  agentSkills: AgentSkillConnection;
  /** Finds a workspace API key belonging to this workspace by UUID, or returns null if not found. */
  apiKey?: Maybe<WorkspaceApiKey>;
  /** When the workspace was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Finds a managed file owned by this workspace by UUID, or returns null if not found. */
  file?: Maybe<WorkspaceFile>;
  /** Managed files owned by this workspace, with cursor pagination and optional reference-status filtering. */
  files: WorkspaceFileConnection;
  /** The workspace's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** Email invitations issued for this workspace and visible to the current caller. */
  invitations: WorkspaceInvitationConnection;
  /** Issue statuses configured in this workspace, ordered by category progression and `position` ascending by default. */
  issueStatuses: IssueStatusConnection;
  /** The workspace's default ISO 639-1 language code. Defaults to en. */
  language: Scalars["String"]["output"];
  /** Members (users and service accounts) belonging to this workspace. */
  members: WorkspaceMemberConnection;
  /** Bounded count of members in this workspace matching the supplied filter criteria. */
  membersCount: Count;
  /** Human-readable display name of the workspace. */
  name: Scalars["String"]["output"];
  /** Project statuses configured in this workspace, ordered by category progression and `position` ascending by default. */
  projectStatuses: ProjectStatusConnection;
  /** Unique URL-safe slug identifying the workspace in URLs and headers. */
  slug: Scalars["String"]["output"];
  /** The workspace's IANA time zone. Defaults to UTC. */
  timezone: Scalars["String"]["output"];
  /** When the workspace record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceAgentSkillsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["AgentSkillFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<AgentSkillOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceApiKeyArgs = {
  id: Scalars["ID"]["input"];
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceFileArgs = {
  id: Scalars["ID"]["input"];
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceFilesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  customViewId?: InputMaybe<Scalars["ID"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFileFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceFileOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  used?: InputMaybe<Scalars["Boolean"]["input"]>;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceInvitationsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceInvitationFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceInvitationOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceIssueStatusesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["IssueStatusFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<IssueStatusOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceMembersArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceMemberOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceMembersCountArgs = {
  filter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** An isolated multi-tenant workspace containing members, invitations, files, and domain resources. */
export type WorkspaceProjectStatusesArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["ProjectStatusFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  includeArchived?: InputMaybe<Scalars["Boolean"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<ProjectStatusOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** Public metadata for a workspace API key owned by a `WorkspaceMember` (typically a service account), with secret key material omitted. */
export type WorkspaceApiKey = {
  __typename?: "WorkspaceApiKey";
  /** When the API key was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created this API key, or null if removed or unreadable. */
  createdBy?: Maybe<WorkspaceMember>;
  /** When the API key expires and stops authenticating requests, in UTC. Null if the key does not expire. */
  expiresAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The API key's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** When the API key's metadata or permissions were last modified, in UTC. Null if unmodified since creation; unaffected by key usage. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified this API key, or null if unmodified or unreadable. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** When the API key was last used to authenticate a request, in UTC. Null if never used. */
  lastUsedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The `WorkspaceMember` (typically a service account) that owns this API key, or null if unreadable. */
  member?: Maybe<WorkspaceMember>;
  /** Human-readable label identifying the API key. */
  name: Scalars["String"]["output"];
  /** Scoped workspace permissions granted to this API key (an empty list inherits the owning member's allowed permissions). */
  permissions: Array<WorkspaceApiKeyPermission>;
  /** Public prefix prepended to the API key token (such as `nb_`), or null if none was configured. */
  prefix?: Maybe<Scalars["String"]["output"]>;
  /** When the API key was permanently revoked, in UTC. Null while active; revoked keys cannot be re-enabled. */
  revokedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who permanently revoked this API key, or null while active or if unreadable. */
  revokedBy?: Maybe<WorkspaceMember>;
  /** Non-secret leading characters of the API key shown for identification, or null if unavailable. */
  start?: Maybe<Scalars["String"]["output"]>;
  /** When the API key record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A paginated connection of workspace API keys and pagination metadata. */
export type WorkspaceApiKeyConnection = {
  __typename?: "WorkspaceApiKeyConnection";
  /** A list of edges. */
  edges: Array<WorkspaceApiKeyEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one WorkspaceApiKey and a cursor during pagination. */
export type WorkspaceApiKeyEdge = {
  __typename?: "WorkspaceApiKeyEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of WorkspaceApiKeyEdge. */
  node: WorkspaceApiKey;
};

/** Ordering options for workspace api key connections. */
export type WorkspaceApiKeyOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order workspace api keys by. */
  field: WorkspaceApiKeyOrderField;
};

/** Properties by which workspace api key connections can be ordered. */
export const WorkspaceApiKeyOrderField = {
  /** Order workspace api keys by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order workspace api keys by unique identifier. */
  ID: "ID",
  /** Order workspace api keys by `last_modified_at`. */
  LAST_MODIFIED_AT: "LAST_MODIFIED_AT",
  /** Order workspace api keys by `last_used_at`. */
  LAST_USED_AT: "LAST_USED_AT",
  /** Order workspace api keys by `revoked_at`. */
  REVOKED_AT: "REVOKED_AT",
} as const;

export type WorkspaceApiKeyOrderField =
  (typeof WorkspaceApiKeyOrderField)[keyof typeof WorkspaceApiKeyOrderField];
/** Workspace permissions that can be scoped onto a workspace API key. */
export const WorkspaceApiKeyPermission = {
  /** Grants the `issue:manage` permission. */
  ISSUE__MANAGE: "ISSUE__MANAGE",
  /** Grants the `project-management:read` permission. */
  PROJECT_MANAGEMENT__READ: "PROJECT_MANAGEMENT__READ",
  /** Grants the `project-management:write` permission. */
  PROJECT_MANAGEMENT__WRITE: "PROJECT_MANAGEMENT__WRITE",
  /** Grants the `project:manage` permission. */
  PROJECT__MANAGE: "PROJECT__MANAGE",
  /** Allows listing and reading workspace-scoped API keys. */
  WORKSPACE_API_KEY__READ: "WORKSPACE_API_KEY__READ",
  /** Allows creating, updating, and revoking workspace-scoped API keys. */
  WORKSPACE_API_KEY__WRITE: "WORKSPACE_API_KEY__WRITE",
  /** Allows creating and canceling workspace member invitations. */
  WORKSPACE_MEMBER__INVITE: "WORKSPACE_MEMBER__INVITE",
  /** Allows listing and reading members in the current workspace. */
  WORKSPACE_MEMBER__READ: "WORKSPACE_MEMBER__READ",
  /** Allows granting and revoking explicit workspace permissions on members. */
  WORKSPACE_MEMBER__SET_PERMISSIONS: "WORKSPACE_MEMBER__SET_PERMISSIONS",
  /** Allows assigning and modifying workspace roles on members. */
  WORKSPACE_MEMBER__SET_ROLES: "WORKSPACE_MEMBER__SET_ROLES",
  /** Allows adding, updating, and removing members in the current workspace. */
  WORKSPACE_MEMBER__WRITE: "WORKSPACE_MEMBER__WRITE",
  /** Allows reading service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__READ: "WORKSPACE_SERVICE_ACCOUNT__READ",
  /** Allows creating, updating, and deleting service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__WRITE: "WORKSPACE_SERVICE_ACCOUNT__WRITE",
  /** Allows permanently deleting the current workspace. */
  WORKSPACE__DELETE: "WORKSPACE__DELETE",
  /** Allows reading the current workspace's profile and metadata. */
  WORKSPACE__READ: "WORKSPACE__READ",
  /** Allows updating the current workspace's settings and configuration. */
  WORKSPACE__UPDATE: "WORKSPACE__UPDATE",
} as const;

export type WorkspaceApiKeyPermission =
  (typeof WorkspaceApiKeyPermission)[keyof typeof WorkspaceApiKeyPermission];
/** A permission option in the workspace API-key catalog and whether the current caller can grant it. */
export type WorkspaceApiKeyPermissionOption = {
  __typename?: "WorkspaceApiKeyPermissionOption";
  /** Whether configuration selects this permission by default for new workspace API keys. */
  default: Scalars["Boolean"]["output"];
  /** Whether the current caller is allowed to grant this permission on a workspace API key. */
  grantable: Scalars["Boolean"]["output"];
  /** Workspace API key permission represented by this option. */
  permission: WorkspaceApiKeyPermission;
};

/** A paginated connection of workspaces and pagination metadata. */
export type WorkspaceConnection = {
  __typename?: "WorkspaceConnection";
  /** A list of edges. */
  edges: Array<WorkspaceEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** A member's private or shared list configuration within one workspace. */
export type WorkspaceCustomView = CustomView & {
  __typename?: "WorkspaceCustomView";
  /** When the resource was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Arguments to replay on the registered list. */
  definition: CustomViewDefinition;
  /** Stable view identifier. */
  id: Scalars["ID"]["output"];
  /** Name displayed in the list of views. */
  name: Scalars["String"]["output"];
  /** Workspace member who owns this view, including after sharing. */
  ownerId: Scalars["ID"]["output"];
  /** Registered resource whose list accepts this definition. */
  resourceType: CustomViewResourceType;
  /** Whether other members with access to the resource can use this view. */
  shared: Scalars["Boolean"]["output"];
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
};

/** A cursor-paginated list of workspace views. */
export type WorkspaceCustomViewConnection = {
  __typename?: "WorkspaceCustomViewConnection";
  /** A list of edges. */
  edges: Array<WorkspaceCustomViewEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one WorkspaceCustomView and a cursor during pagination. */
export type WorkspaceCustomViewEdge = {
  __typename?: "WorkspaceCustomViewEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of WorkspaceCustomViewEdge. */
  node: WorkspaceCustomView;
};

/** Ordering options for workspace custom view connections. */
export type WorkspaceCustomViewOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order workspace custom views by. */
  field: WorkspaceCustomViewOrderField;
};

/** Properties by which workspace custom view connections can be ordered. */
export const WorkspaceCustomViewOrderField = {
  /** Order workspace custom views by unique identifier. */
  ID: "ID",
} as const;

export type WorkspaceCustomViewOrderField =
  (typeof WorkspaceCustomViewOrderField)[keyof typeof WorkspaceCustomViewOrderField];
/** Registered list resources for saved views. */
export const WorkspaceCustomViewResourceType = {
  /** Views of ISSUE resources. */
  ISSUE: "ISSUE",
  /** Views of PROJECT resources. */
  PROJECT: "PROJECT",
  /** Views of WORKSPACE_FILE resources. */
  WORKSPACE_FILE: "WORKSPACE_FILE",
} as const;

export type WorkspaceCustomViewResourceType =
  (typeof WorkspaceCustomViewResourceType)[keyof typeof WorkspaceCustomViewResourceType];
/** An auto-generated type which holds one Workspace and a cursor during pagination. */
export type WorkspaceEdge = {
  __typename?: "WorkspaceEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of WorkspaceEdge. */
  node: Workspace;
};

/** A managed file owned by a workspace, with lifecycle status, reference tracking, member audit actors, and signed download URL. */
export type WorkspaceFile = {
  __typename?: "WorkspaceFile";
  /** Optional alternative text describing the file for accessibility. Null if unset. */
  alt?: Maybe<Scalars["String"]["output"]>;
  /** When the file record was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** The workspace member who created the file. Null if created by a system process or if the member is not readable by the caller. */
  createdBy?: Maybe<WorkspaceMember>;
  /** Original or updated display file name including extension. */
  filename: Scalars["String"]["output"];
  /** The file's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** Whether at least one domain resource currently holds an active reference to this file. */
  isUsed: Scalars["Boolean"]["output"];
  /** When the file metadata was last modified, in UTC. Null if never modified after creation. */
  lastModifiedAt?: Maybe<Scalars["DateTime"]["output"]>;
  /** The workspace member who last modified the file metadata. Null if never modified or if the member is not readable by the caller. */
  lastModifiedBy?: Maybe<WorkspaceMember>;
  /** Detected MIME media type of the stored file (such as `image/png`). Null until ingestion finishes. */
  mimeType?: Maybe<Scalars["String"]["output"]>;
  /** Size of the stored file in bytes. Null until ingestion finishes. */
  size?: Maybe<Scalars["Int"]["output"]>;
  /** Current ingestion or deletion lifecycle status of the file. */
  status: FileStatus;
  /** When the file record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** Short-lived signed download URL for the workspace file. Null unless `status` is `READY`. */
  url?: Maybe<Scalars["String"]["output"]>;
};

/** A paginated connection of workspace-owned files and pagination metadata. */
export type WorkspaceFileConnection = {
  __typename?: "WorkspaceFileConnection";
  /** A list of edges. */
  edges: Array<WorkspaceFileEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one WorkspaceFile and a cursor during pagination. */
export type WorkspaceFileEdge = {
  __typename?: "WorkspaceFileEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of WorkspaceFileEdge. */
  node: WorkspaceFile;
};

/** Ordering options for workspace file connections. */
export type WorkspaceFileOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order workspace files by. */
  field: WorkspaceFileOrderField;
};

/** Properties by which workspace file connections can be ordered. */
export const WorkspaceFileOrderField = {
  /** Order workspace files by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order workspace files by `filename`. */
  FILENAME: "FILENAME",
  /** Order workspace files by unique identifier. */
  ID: "ID",
} as const;

export type WorkspaceFileOrderField =
  (typeof WorkspaceFileOrderField)[keyof typeof WorkspaceFileOrderField];
/** An email invitation authorizing a recipient to join a workspace with pre-assigned roles. */
export type WorkspaceInvitation = {
  __typename?: "WorkspaceInvitation";
  /** When the invitation was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Email address of the invited recipient allowed to accept the invitation. */
  email: Scalars["String"]["output"];
  /** When the invitation expires and can no longer be accepted, in UTC. */
  expiresAt: Scalars["DateTime"]["output"];
  /** The workspace invitation's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** The user who sent this workspace invitation. */
  inviter: User;
  /** Workspace roles that will be assigned to the member when the invitation is accepted. */
  roles: Array<WorkspaceRole>;
  /** Current status of the invitation (`PENDING`, `ACCEPTED`, `REJECTED`, or `CANCELED`). */
  status: WorkspaceInvitationStatus;
  /** When the resource record was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** The workspace to which the recipient was invited. */
  workspace: Workspace;
  /** UUID of the workspace to which the recipient was invited. */
  workspaceId: Scalars["ID"]["output"];
};

/** A paginated connection of workspace invitations and pagination metadata. */
export type WorkspaceInvitationConnection = {
  __typename?: "WorkspaceInvitationConnection";
  /** A list of edges. */
  edges: Array<WorkspaceInvitationEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one WorkspaceInvitation and a cursor during pagination. */
export type WorkspaceInvitationEdge = {
  __typename?: "WorkspaceInvitationEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of WorkspaceInvitationEdge. */
  node: WorkspaceInvitation;
};

/** Ordering options for workspace invitation connections. */
export type WorkspaceInvitationOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order workspace invitations by. */
  field: WorkspaceInvitationOrderField;
};

/** Properties by which workspace invitation connections can be ordered. */
export const WorkspaceInvitationOrderField = {
  /** Order workspace invitations by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order workspace invitations by unique identifier. */
  ID: "ID",
} as const;

export type WorkspaceInvitationOrderField =
  (typeof WorkspaceInvitationOrderField)[keyof typeof WorkspaceInvitationOrderField];
/** Lifecycle state of an email invitation to join a workspace. */
export const WorkspaceInvitationStatus = {
  /** Invitation has been accepted by the invitee and converted into a workspace membership. */
  ACCEPTED: "ACCEPTED",
  /** Invitation was revoked before being accepted or rejected. */
  CANCELED: "CANCELED",
  /** Invitation is awaiting a response from the invitee. */
  PENDING: "PENDING",
  /** Invitation was declined by the invitee. */
  REJECTED: "REJECTED",
} as const;

export type WorkspaceInvitationStatus =
  (typeof WorkspaceInvitationStatus)[keyof typeof WorkspaceInvitationStatus];
/** A user membership or non-interactive service-account principal within a workspace. */
export type WorkspaceMember = {
  __typename?: "WorkspaceMember";
  /** Personal AI assistant skills owned by this workspace member and visible to the current caller. */
  agentSkills: AgentSkillConnection;
  /** Workspace API keys owned by this workspace member, including active and revoked keys. */
  apiKeys: WorkspaceApiKeyConnection;
  /** When the workspace membership was created, in UTC. */
  createdAt: Scalars["DateTime"]["output"];
  /** Contact email address shared inside this workspace, or null if unset (such as on service accounts). */
  email?: Maybe<Scalars["String"]["output"]>;
  /** The workspace member's unique UUIDv7 identifier. */
  id: Scalars["ID"]["output"];
  /** Display name of the member inside this workspace, independent of the global user profile. */
  name: Scalars["String"]["output"];
  /** Additional explicit workspace permission overrides granted to this member. */
  permissions: Array<WorkspacePermission>;
  /** Workspace roles assigned to this member. */
  roles: Array<WorkspaceRole>;
  /** Whether the workspace member is `ACTIVE` or `DISABLED`. */
  status: WorkspaceMemberStatus;
  /** Whether this member represents a human login user (`USER`) or an automation identity (`SERVICE_ACCOUNT`). */
  type: WorkspaceMemberType;
  /** When the workspace membership was last updated, in UTC. */
  updatedAt: Scalars["DateTime"]["output"];
  /** The linked platform `User` account for `USER` memberships, or null for `SERVICE_ACCOUNT` members or when unreadable. */
  user?: Maybe<User>;
  /** UUID of the workspace that owns this member. */
  workspaceId: Scalars["ID"]["output"];
};

/** A user membership or non-interactive service-account principal within a workspace. */
export type WorkspaceMemberAgentSkillsArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["AgentSkillFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<AgentSkillOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A user membership or non-interactive service-account principal within a workspace. */
export type WorkspaceMemberApiKeysArgs = {
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceApiKeyFilter"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
};

/** A paginated connection of workspace members and pagination metadata. */
export type WorkspaceMemberConnection = {
  __typename?: "WorkspaceMemberConnection";
  /** A list of edges. */
  edges: Array<WorkspaceMemberEdge>;
  /** Information to aid in pagination. */
  pageInfo: PageInfo;
};

/** An auto-generated type which holds one WorkspaceMember and a cursor during pagination. */
export type WorkspaceMemberEdge = {
  __typename?: "WorkspaceMemberEdge";
  /** A cursor for use in pagination. */
  cursor: Scalars["String"]["output"];
  /** The item at the end of WorkspaceMemberEdge. */
  node: WorkspaceMember;
};

/** Ordering options for workspace member connections. */
export type WorkspaceMemberOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order workspace members by. */
  field: WorkspaceMemberOrderField;
};

/** Properties by which workspace member connections can be ordered. */
export const WorkspaceMemberOrderField = {
  /** Order workspace members by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order workspace members by unique identifier. */
  ID: "ID",
} as const;

export type WorkspaceMemberOrderField =
  (typeof WorkspaceMemberOrderField)[keyof typeof WorkspaceMemberOrderField];
/** Whether a workspace member identity is active or administratively disabled. */
export const WorkspaceMemberStatus = {
  /** Member is active and can access workspace resources according to assigned roles and permissions. */
  ACTIVE: "ACTIVE",
  /** Member is suspended from accessing the workspace while preserving historical audit attribution. */
  DISABLED: "DISABLED",
} as const;

export type WorkspaceMemberStatus =
  (typeof WorkspaceMemberStatus)[keyof typeof WorkspaceMemberStatus];
/** Kind of principal represented by a workspace member record. */
export const WorkspaceMemberType = {
  /** Non-interactive workspace automation identity authenticated via workspace API keys. */
  SERVICE_ACCOUNT: "SERVICE_ACCOUNT",
  /** Interactive human membership linked to a platform `User` account. */
  USER: "USER",
} as const;

export type WorkspaceMemberType =
  (typeof WorkspaceMemberType)[keyof typeof WorkspaceMemberType];
/** Ordering options for workspace connections. */
export type WorkspaceOrder = {
  /** The ordering direction. */
  direction: OrderDirection;
  /** The field to order workspaces by. */
  field: WorkspaceOrderField;
};

/** Properties by which workspace connections can be ordered. */
export const WorkspaceOrderField = {
  /** Order workspaces by `created_at`. */
  CREATED_AT: "CREATED_AT",
  /** Order workspaces by unique identifier. */
  ID: "ID",
} as const;

export type WorkspaceOrderField =
  (typeof WorkspaceOrderField)[keyof typeof WorkspaceOrderField];
/** Workspace-scoped permissions that can be granted to workspace members via roles or explicit overrides. */
export const WorkspacePermission = {
  /** Grants the `issue:manage` permission. */
  ISSUE__MANAGE: "ISSUE__MANAGE",
  /** Grants the `project-management:read` permission. */
  PROJECT_MANAGEMENT__READ: "PROJECT_MANAGEMENT__READ",
  /** Grants the `project-management:write` permission. */
  PROJECT_MANAGEMENT__WRITE: "PROJECT_MANAGEMENT__WRITE",
  /** Grants the `project:manage` permission. */
  PROJECT__MANAGE: "PROJECT__MANAGE",
  /** Allows listing and reading workspace-scoped API keys. */
  WORKSPACE_API_KEY__READ: "WORKSPACE_API_KEY__READ",
  /** Allows creating, updating, and revoking workspace-scoped API keys. */
  WORKSPACE_API_KEY__WRITE: "WORKSPACE_API_KEY__WRITE",
  /** Allows creating and canceling workspace member invitations. */
  WORKSPACE_MEMBER__INVITE: "WORKSPACE_MEMBER__INVITE",
  /** Allows listing and reading members in the current workspace. */
  WORKSPACE_MEMBER__READ: "WORKSPACE_MEMBER__READ",
  /** Allows granting and revoking explicit workspace permissions on members. */
  WORKSPACE_MEMBER__SET_PERMISSIONS: "WORKSPACE_MEMBER__SET_PERMISSIONS",
  /** Allows assigning and modifying workspace roles on members. */
  WORKSPACE_MEMBER__SET_ROLES: "WORKSPACE_MEMBER__SET_ROLES",
  /** Allows adding, updating, and removing members in the current workspace. */
  WORKSPACE_MEMBER__WRITE: "WORKSPACE_MEMBER__WRITE",
  /** Allows reading service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__READ: "WORKSPACE_SERVICE_ACCOUNT__READ",
  /** Allows creating, updating, and deleting service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__WRITE: "WORKSPACE_SERVICE_ACCOUNT__WRITE",
  /** Allows permanently deleting the current workspace. */
  WORKSPACE__DELETE: "WORKSPACE__DELETE",
  /** Allows reading the current workspace's profile and metadata. */
  WORKSPACE__READ: "WORKSPACE__READ",
  /** Allows updating the current workspace's settings and configuration. */
  WORKSPACE__UPDATE: "WORKSPACE__UPDATE",
} as const;

export type WorkspacePermission =
  (typeof WorkspacePermission)[keyof typeof WorkspacePermission];
/** A configured workspace permission and whether the current caller is permitted to grant it. */
export type WorkspacePermissionOption = {
  __typename?: "WorkspacePermissionOption";
  /** Whether this permission falls within the current caller's workspace grant ceiling. */
  grantable: Scalars["Boolean"]["output"];
  /** Workspace permission represented by this option. */
  permission: WorkspacePermission;
};

/** Workspace-scoped roles assignable to workspace members and invitations. */
export const WorkspaceRole = {
  /** Workspace administrator role permitted to update workspace settings and manage members, invitations, and service accounts. */
  ADMIN: "ADMIN",
  /** Standard workspace member role permitted to collaborate within the workspace. */
  MEMBER: "MEMBER",
  /** Workspace owner role with full control over the workspace, including deletion, members, service accounts, and API keys. */
  OWNER: "OWNER",
} as const;

export type WorkspaceRole = (typeof WorkspaceRole)[keyof typeof WorkspaceRole];
/** A configured workspace role and whether the current caller is permitted to assign it. */
export type WorkspaceRoleOption = {
  __typename?: "WorkspaceRoleOption";
  /** Whether this role falls within the current caller's workspace grant ceiling. */
  grantable: Scalars["Boolean"]["output"];
  /** Workspace role represented by this option. */
  role: WorkspaceRole;
};

export type SystemApiKeysQueryVariables = Exact<{
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["SystemApiKeyFilter"]["input"]>;
  orderBy?: InputMaybe<SystemApiKeyOrder>;
}>;

export type SystemApiKeysQuery = {
  __typename?: "Query";
  systemApiKeys: {
    __typename?: "SystemApiKeyConnection";
    edges: Array<{
      __typename?: "SystemApiKeyEdge";
      node: {
        __typename?: "SystemApiKey";
        id: string;
        name: string;
        revokedAt?: any | null;
        permissions: Array<SystemApiKeyPermission>;
        prefix?: string | null;
        start?: string | null;
        createdAt: any;
        lastUsedAt?: any | null;
        expiresAt?: any | null;
        systemAccount?: {
          __typename: "SystemAccount";
          id: string;
          name: string;
        } | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      hasPreviousPage: boolean;
      startCursor?: string | null;
      endCursor?: string | null;
    };
  };
};

export type ManagedSystemAccountsQueryVariables = Exact<{
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["SystemAccountFilter"]["input"]>;
  orderBy?: InputMaybe<SystemAccountOrder>;
}>;

export type ManagedSystemAccountsQuery = {
  __typename?: "Query";
  systemAccounts: {
    __typename?: "SystemAccountConnection";
    edges: Array<{
      __typename?: "SystemAccountEdge";
      node: {
        __typename?: "SystemAccount";
        id: string;
        name: string;
        enabled: boolean;
        permissions: Array<SystemAccountPermission>;
        createdAt: any;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      hasPreviousPage: boolean;
      startCursor?: string | null;
      endCursor?: string | null;
    };
  };
};

export type GetAdminUserNeighborsQueryVariables = Exact<{
  cursor: Scalars["String"]["input"];
  query?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["UserFilter"]["input"]>;
  orderBy?: InputMaybe<UserOrder>;
}>;

export type GetAdminUserNeighborsQuery = {
  __typename?: "Query";
  previous: {
    __typename?: "UserConnection";
    edges: Array<{
      __typename?: "UserEdge";
      cursor: string;
      node: { __typename?: "User"; id: string };
    }>;
  };
  next: {
    __typename?: "UserConnection";
    edges: Array<{
      __typename?: "UserEdge";
      cursor: string;
      node: { __typename?: "User"; id: string };
    }>;
  };
};

export type GetUserFromUserRouteQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
  sessionsAfter?: InputMaybe<Scalars["String"]["input"]>;
  includeSessions?: Scalars["Boolean"]["input"];
  includeRoles?: Scalars["Boolean"]["input"];
  includePermissions?: Scalars["Boolean"]["input"];
}>;

export type GetUserFromUserRouteQuery = {
  __typename?: "Query";
  user?: {
    __typename?: "User";
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image?: string | null;
    roles: Array<UserRole>;
    permissions: Array<UserPermission>;
    banned: boolean;
    banReason?: string | null;
    banExpiresAt?: any | null;
    createdAt: any;
    updatedAt: any;
    sessions?: {
      __typename?: "SessionConnection";
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
      edges: Array<{
        __typename?: "SessionEdge";
        node: {
          __typename?: "Session";
          id: string;
          expiresAt: any;
          ipAddress?: string | null;
          userAgent?: string | null;
          createdAt: any;
        };
      }>;
    };
  } | null;
  userRoles?: Array<{
    __typename?: "UserRoleOption";
    role: UserRole;
    grantable: boolean;
  }>;
  userPermissions?: Array<{
    __typename?: "UserPermissionOption";
    permission: UserPermission;
    grantable: boolean;
  }>;
};

export type UpdateManagedUserFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateUserInput;
}>;

export type UpdateManagedUserFromUserRouteMutation = {
  __typename?: "Mutation";
  updateUser: { __typename?: "UpdateUserPayload"; id: string };
};

export type SetUserPermissionsFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: SetUserPermissionsInput;
}>;

export type SetUserPermissionsFromUserRouteMutation = {
  __typename?: "Mutation";
  setUserPermissions: { __typename?: "SetUserPermissionsPayload"; id: string };
};

export type SetUserRolesFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: SetUserRolesInput;
}>;

export type SetUserRolesFromUserRouteMutation = {
  __typename?: "Mutation";
  setUserRoles: { __typename?: "SetUserRolesPayload"; id: string };
};

export type BanUserFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input?: InputMaybe<BanUserInput>;
}>;

export type BanUserFromUserRouteMutation = {
  __typename?: "Mutation";
  banUser: { __typename?: "BanUserPayload"; id: string };
};

export type UnbanUserFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type UnbanUserFromUserRouteMutation = {
  __typename?: "Mutation";
  unbanUser: { __typename?: "UnbanUserPayload"; id: string };
};

export type SetUserPasswordFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: SetUserPasswordInput;
}>;

export type SetUserPasswordFromUserRouteMutation = {
  __typename?: "Mutation";
  setUserPassword: boolean;
};

export type RevokeUserSessionFromUserRouteMutationVariables = Exact<{
  userId: Scalars["ID"]["input"];
  id: Scalars["ID"]["input"];
}>;

export type RevokeUserSessionFromUserRouteMutation = {
  __typename?: "Mutation";
  revokeSession: boolean;
};

export type RevokeUserSessionsFromUserRouteMutationVariables = Exact<{
  userId: Scalars["ID"]["input"];
}>;

export type RevokeUserSessionsFromUserRouteMutation = {
  __typename?: "Mutation";
  revokeUserSessions: boolean;
};

export type DeleteUserFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteUserFromUserRouteMutation = {
  __typename?: "Mutation";
  deleteUser: { __typename?: "DeleteUserPayload"; id: string };
};

export type ImpersonateUserFromUserRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type ImpersonateUserFromUserRouteMutation = {
  __typename?: "Mutation";
  impersonateUser: { __typename?: "User"; id: string };
};

export type CreateUserFromCreateUserRouteMutationVariables = Exact<{
  input: CreateUserInput;
}>;

export type CreateUserFromCreateUserRouteMutation = {
  __typename?: "Mutation";
  createUser: { __typename?: "CreateUserPayload"; id: string };
};

export type GetUsersFromUsersRouteQueryVariables = Exact<{
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["UserFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  orderBy?: InputMaybe<UserOrder>;
}>;

export type GetUsersFromUsersRouteQuery = {
  __typename?: "Query";
  users: {
    __typename?: "UserConnection";
    edges: Array<{
      __typename?: "UserEdge";
      node: {
        __typename?: "User";
        id: string;
        name: string;
        email: string;
        emailVerified: boolean;
        banned: boolean;
        createdAt: any;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      hasPreviousPage: boolean;
      startCursor?: string | null;
      endCursor?: string | null;
    };
  };
};

export type SignOutFromSidebarUserMutationVariables = Exact<{
  [key: string]: never;
}>;

export type SignOutFromSidebarUserMutation = {
  __typename?: "Mutation";
  signOut: boolean;
};

export type GetWorkspacesFromWorkspaceSwitcherQueryVariables = Exact<{
  first?: InputMaybe<Scalars["Int"]["input"]>;
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  orderBy?: InputMaybe<WorkspaceOrder>;
}>;

export type GetWorkspacesFromWorkspaceSwitcherQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    workspaces: {
      __typename?: "WorkspaceConnection";
      edges: Array<{
        __typename?: "WorkspaceEdge";
        node: {
          __typename?: "Workspace";
          id: string;
          slug: string;
          name: string;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        hasPreviousPage: boolean;
        startCursor?: string | null;
        endCursor?: string | null;
      };
    };
  } | null;
};

export type GetCurrentUserFromAuthenticatedRouteQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetCurrentUserFromAuthenticatedRouteQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    id: string;
    name: string;
    email: string;
    language: string;
    timezone: string;
    updatedAt: any;
    permissions: Array<UserPermission>;
  } | null;
  currentSession?: {
    __typename?: "Session";
    createdAt: any;
    impersonatedById?: string | null;
  } | null;
  currentAbilityRules: Array<{
    __typename?: "AuthAbilityRuleType";
    actions: Array<string>;
    subjects: Array<string>;
    fields?: Array<string> | null;
    conditions?: Record<string, unknown> | null;
    inverted: boolean;
    reason?: string | null;
  }>;
};

export type StopImpersonatingFromAuthenticatedRouteMutationVariables = Exact<{
  [key: string]: never;
}>;

export type StopImpersonatingFromAuthenticatedRouteMutation = {
  __typename?: "Mutation";
  stopImpersonating?: { __typename?: "User"; id: string } | null;
};

export type OauthConsentWorkspacesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type OauthConsentWorkspacesQuery = {
  __typename?: "Query";
  oauthScopes: Array<{
    __typename?: "OAuthScopeOption";
    scope: OAuthScope;
    value: string;
  }>;
  currentUser?: {
    __typename?: "User";
    workspaces: {
      __typename?: "WorkspaceConnection";
      edges: Array<{
        __typename?: "WorkspaceEdge";
        node: {
          __typename?: "Workspace";
          id: string;
          name: string;
          slug: string;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  } | null;
};

export type GetUserApiKeyDetailsQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type GetUserApiKeyDetailsQuery = {
  __typename?: "Query";
  userApiKeyPermissions: Array<{
    __typename?: "UserApiKeyPermissionOption";
    permission: UserApiKeyPermission;
    grantable: boolean;
    default: boolean;
  }>;
  currentUser?: {
    __typename?: "User";
    apiKey?: {
      __typename?: "UserApiKey";
      id: string;
      name: string;
      start?: string | null;
      prefix?: string | null;
      revokedAt?: any | null;
      permissions: Array<UserApiKeyPermission>;
      createdAt: any;
      updatedAt: any;
      lastUsedAt?: any | null;
      expiresAt?: any | null;
    } | null;
  } | null;
};

export type GetUserApiKeyNeighborsQueryVariables = Exact<{
  cursor: Scalars["String"]["input"];
  filter?: InputMaybe<Scalars["UserApiKeyFilter"]["input"]>;
  orderBy?: InputMaybe<UserApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetUserApiKeyNeighborsQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    id: string;
    previous: {
      __typename?: "UserApiKeyConnection";
      edges: Array<{
        __typename?: "UserApiKeyEdge";
        cursor: string;
        node: { __typename?: "UserApiKey"; id: string };
      }>;
    };
    next: {
      __typename?: "UserApiKeyConnection";
      edges: Array<{
        __typename?: "UserApiKeyEdge";
        cursor: string;
        node: { __typename?: "UserApiKey"; id: string };
      }>;
    };
  } | null;
};

export type CreateUserApiKeyMutationVariables = Exact<{
  input: CreateUserApiKeyInput;
}>;

export type CreateUserApiKeyMutation = {
  __typename?: "Mutation";
  createUserApiKey: {
    __typename?: "CreateUserApiKeyResult";
    apiKey: string;
    entity: {
      __typename?: "UserApiKey";
      id: string;
      name: string;
      start?: string | null;
      prefix?: string | null;
      revokedAt?: any | null;
      permissions: Array<UserApiKeyPermission>;
      createdAt: any;
      lastUsedAt?: any | null;
      expiresAt?: any | null;
    };
  };
};

export type GetUserApiKeyOptionsQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetUserApiKeyOptionsQuery = {
  __typename?: "Query";
  userApiKeyPermissions: Array<{
    __typename?: "UserApiKeyPermissionOption";
    permission: UserApiKeyPermission;
    grantable: boolean;
    default: boolean;
  }>;
};

export type GetUserApiKeysQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  filter?: InputMaybe<Scalars["UserApiKeyFilter"]["input"]>;
  orderBy?: InputMaybe<UserApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetUserApiKeysQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    apiKeys: {
      __typename?: "UserApiKeyConnection";
      edges: Array<{
        __typename?: "UserApiKeyEdge";
        node: {
          __typename?: "UserApiKey";
          id: string;
          name: string;
          start?: string | null;
          prefix?: string | null;
          revokedAt?: any | null;
          permissions: Array<UserApiKeyPermission>;
          createdAt: any;
          lastUsedAt?: any | null;
          expiresAt?: any | null;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        endCursor?: string | null;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
        startCursor?: string | null;
      };
    };
  } | null;
};

export type UpdateUserFromUserRouteMutationVariables = Exact<{
  input: AuthUpdateUserInput;
}>;

export type UpdateUserFromUserRouteMutation = {
  __typename?: "Mutation";
  updateCurrentUser: boolean;
};

export type ChangeEmailFromUserRouteMutationVariables = Exact<{
  input: AuthChangeEmailInput;
}>;

export type ChangeEmailFromUserRouteMutation = {
  __typename?: "Mutation";
  changeCurrentUserEmail: boolean;
};

export type ChangePasswordFromUserSecurityMutationVariables = Exact<{
  input: AuthChangePasswordInput;
}>;

export type ChangePasswordFromUserSecurityMutation = {
  __typename?: "Mutation";
  changeCurrentUserPassword: {
    __typename?: "AuthChangePasswordResultType";
    token?: string | null;
  };
};

export type GetSessionsFromUserSecurityQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetSessionsFromUserSecurityQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    id: string;
    sessions: {
      __typename?: "SessionConnection";
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
      edges: Array<{
        __typename?: "SessionEdge";
        node: {
          __typename?: "Session";
          id: string;
          current: boolean;
          expiresAt: any;
          ipAddress?: string | null;
          userAgent?: string | null;
          createdAt: any;
        };
      }>;
    };
  } | null;
};

export type RevokeSessionFromUserSecurityMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type RevokeSessionFromUserSecurityMutation = {
  __typename?: "Mutation";
  revokeCurrentUserSession: boolean;
};

export type RevokeOtherSessionsFromUserSecurityMutationVariables = Exact<{
  [key: string]: never;
}>;

export type RevokeOtherSessionsFromUserSecurityMutation = {
  __typename?: "Mutation";
  revokeCurrentUserOtherSessions: boolean;
};

export type GetAccountsFromUserSecurityQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetAccountsFromUserSecurityQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    id: string;
    accounts: {
      __typename?: "AccountConnection";
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
      edges: Array<{
        __typename?: "AccountEdge";
        node: {
          __typename?: "Account";
          id: string;
          accountId: string;
          providerId: string;
          scopes: Array<string>;
          createdAt: any;
        };
      }>;
    };
  } | null;
};

export type GetSocialProvidersFromUserSecurityQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetSocialProvidersFromUserSecurityQuery = {
  __typename?: "Query";
  socialProviders: Array<{
    __typename?: "AuthSocialProviderType";
    id: string;
    name: string;
  }>;
};

export type UnlinkAccountFromUserSecurityMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type UnlinkAccountFromUserSecurityMutation = {
  __typename?: "Mutation";
  unlinkCurrentUserAccount: boolean;
};

export type LinkAccountFromUserSecurityMutationVariables = Exact<{
  input: AuthLinkSocialAccountInput;
}>;

export type LinkAccountFromUserSecurityMutation = {
  __typename?: "Mutation";
  linkCurrentUserAccount: {
    __typename?: "AuthLinkSocialAccountResultType";
    url: string;
    redirect: boolean;
  };
};

export type DeleteUserFromUserSecurityMutationVariables = Exact<{
  input?: InputMaybe<AuthDeleteUserInput>;
}>;

export type DeleteUserFromUserSecurityMutation = {
  __typename?: "Mutation";
  deleteCurrentUser: {
    __typename?: "AuthDeleteUserResultType";
    success: boolean;
    message: string;
  };
};

export type CreateWorkspaceFromCreateWorkspaceRouteMutationVariables = Exact<{
  input: CreateWorkspaceInput;
}>;

export type CreateWorkspaceFromCreateWorkspaceRouteMutation = {
  __typename?: "Mutation";
  createWorkspace: { __typename?: "CreateWorkspacePayload"; id: string };
};

export type CreatedWorkspaceSlugQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type CreatedWorkspaceSlugQuery = {
  __typename?: "Query";
  workspace?: { __typename?: "Workspace"; id: string; slug: string } | null;
};

export type GetWorkspacesFromUserWorkspacesRouteQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  orderBy?: InputMaybe<WorkspaceOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceFilter"]["input"]>;
  invitationFirst?: InputMaybe<Scalars["Int"]["input"]>;
  invitationLast?: InputMaybe<Scalars["Int"]["input"]>;
  invitationAfter?: InputMaybe<Scalars["String"]["input"]>;
  invitationBefore?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetWorkspacesFromUserWorkspacesRouteQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    workspaces: {
      __typename?: "WorkspaceConnection";
      edges: Array<{
        __typename?: "WorkspaceEdge";
        node: {
          __typename?: "Workspace";
          id: string;
          slug: string;
          name: string;
          createdAt: any;
          updatedAt: any;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        endCursor?: string | null;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
        startCursor?: string | null;
      };
    };
    invitations: {
      __typename?: "WorkspaceInvitationConnection";
      edges: Array<{
        __typename?: "WorkspaceInvitationEdge";
        node: {
          __typename?: "WorkspaceInvitation";
          workspaceId: string;
          id: string;
          roles: Array<WorkspaceRole>;
          expiresAt: any;
          workspace: { __typename?: "Workspace"; id: string; name: string };
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        endCursor?: string | null;
        startCursor?: string | null;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
  } | null;
};

export type AcceptWorkspaceInvitationFromUserWorkspacesRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
  }>;

export type AcceptWorkspaceInvitationFromUserWorkspacesRouteMutation = {
  __typename?: "Mutation";
  acceptWorkspaceInvitation: {
    __typename?: "AcceptWorkspaceInvitationPayload";
    id: string;
  };
};

export type RejectWorkspaceInvitationFromUserWorkspacesRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
  }>;

export type RejectWorkspaceInvitationFromUserWorkspacesRouteMutation = {
  __typename?: "Mutation";
  rejectWorkspaceInvitation: {
    __typename?: "RejectWorkspaceInvitationPayload";
    id: string;
  };
};

export type WorkspaceAgentSkillsListQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceAgentSkillsListQuery = {
  __typename?: "Query";
  agentSkills: {
    __typename?: "AgentSkillConnection";
    edges: Array<{
      __typename?: "AgentSkillEdge";
      node: {
        __typename?: "AgentSkill";
        id: string;
        name: string;
        title: string;
        description: string;
        instructions: string;
        member?: { __typename?: "WorkspaceMember"; id: string } | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type CreateWorkspaceAgentSkillMutationVariables = Exact<{
  input: CreateAgentSkillInput;
}>;

export type CreateWorkspaceAgentSkillMutation = {
  __typename?: "Mutation";
  createAgentSkill: { __typename?: "AgentSkill"; id: string };
};

export type UpdateWorkspaceAgentSkillMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateAgentSkillInput;
}>;

export type UpdateWorkspaceAgentSkillMutation = {
  __typename?: "Mutation";
  updateAgentSkill: { __typename?: "AgentSkill"; id: string };
};

export type DeleteWorkspaceAgentSkillMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteWorkspaceAgentSkillMutation = {
  __typename?: "Mutation";
  deleteAgentSkill: string;
};

export type WorkspaceAgentConversationsQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceAgentConversationsQuery = {
  __typename?: "Query";
  agentConversations: {
    __typename?: "AgentConversationConnection";
    edges: Array<{
      __typename?: "AgentConversationEdge";
      node: {
        __typename?: "AgentConversation";
        id: string;
        title?: string | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type CreateAgentConversationMutationVariables = Exact<{
  [key: string]: never;
}>;

export type CreateAgentConversationMutation = {
  __typename?: "Mutation";
  createAgentConversation: { __typename?: "AgentConversation"; id: string };
};

export type AgentConversationHistoryQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
  before?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type AgentConversationHistoryQuery = {
  __typename?: "Query";
  agentConversation?: {
    __typename?: "AgentConversation";
    id: string;
    messages: {
      __typename?: "AgentMessageConnection";
      edges: Array<{
        __typename?: "AgentMessageEdge";
        node: {
          __typename?: "AgentMessage";
          id: string;
          role: string;
          parts: Array<Record<string, unknown>>;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        startCursor?: string | null;
        hasPreviousPage: boolean;
      };
    };
  } | null;
};

export type GetWorkspaceApiKeyDetailsQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type GetWorkspaceApiKeyDetailsQuery = {
  __typename?: "Query";
  workspaceApiKeyPermissions: Array<{
    __typename?: "WorkspaceApiKeyPermissionOption";
    permission: WorkspaceApiKeyPermission;
    grantable: boolean;
    default: boolean;
  }>;
  selectedWorkspace?: {
    __typename?: "Workspace";
    apiKey?: {
      __typename?: "WorkspaceApiKey";
      id: string;
      name: string;
      start?: string | null;
      prefix?: string | null;
      revokedAt?: any | null;
      permissions: Array<WorkspaceApiKeyPermission>;
      createdAt: any;
      updatedAt: any;
      lastUsedAt?: any | null;
      expiresAt?: any | null;
      member?: {
        __typename: "WorkspaceMember";
        id: string;
        name: string;
      } | null;
    } | null;
  } | null;
};

export type GetWorkspaceApiKeyNeighborsQueryVariables = Exact<{
  cursor: Scalars["String"]["input"];
  filter?: InputMaybe<Scalars["WorkspaceApiKeyFilter"]["input"]>;
  orderBy?: InputMaybe<WorkspaceApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetWorkspaceApiKeyNeighborsQuery = {
  __typename?: "Query";
  selectedWorkspace?: { __typename?: "Workspace"; id: string } | null;
  previous: {
    __typename?: "WorkspaceApiKeyConnection";
    edges: Array<{
      __typename?: "WorkspaceApiKeyEdge";
      cursor: string;
      node: { __typename?: "WorkspaceApiKey"; id: string };
    }>;
  };
  next: {
    __typename?: "WorkspaceApiKeyConnection";
    edges: Array<{
      __typename?: "WorkspaceApiKeyEdge";
      cursor: string;
      node: { __typename?: "WorkspaceApiKey"; id: string };
    }>;
  };
};

export type CreateWorkspaceApiKeyMutationVariables = Exact<{
  input: CreateWorkspaceApiKeyInput;
}>;

export type CreateWorkspaceApiKeyMutation = {
  __typename?: "Mutation";
  createWorkspaceApiKey: {
    __typename?: "CreateWorkspaceApiKeyResult";
    apiKey: string;
    entity: {
      __typename?: "WorkspaceApiKey";
      id: string;
      name: string;
      start?: string | null;
      prefix?: string | null;
      revokedAt?: any | null;
      permissions: Array<WorkspaceApiKeyPermission>;
      createdAt: any;
      lastUsedAt?: any | null;
      expiresAt?: any | null;
    };
  };
};

export type GetWorkspaceApiKeyOptionsQueryVariables = Exact<{
  includeWorkspaceMembers?: Scalars["Boolean"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
  memberFilter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
}>;

export type GetWorkspaceApiKeyOptionsQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    members: {
      __typename?: "WorkspaceMemberConnection";
      edges: Array<{
        __typename?: "WorkspaceMemberEdge";
        node: { __typename?: "WorkspaceMember"; id: string; name: string };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        endCursor?: string | null;
        hasNextPage: boolean;
      };
    };
  } | null;
  workspaceApiKeyPermissions: Array<{
    __typename?: "WorkspaceApiKeyPermissionOption";
    permission: WorkspaceApiKeyPermission;
    grantable: boolean;
    default: boolean;
  }>;
};

export type GetWorkspaceApiKeysQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceApiKeyFilter"]["input"]>;
  orderBy?: InputMaybe<WorkspaceApiKeyOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type GetWorkspaceApiKeysQuery = {
  __typename?: "Query";
  workspaceApiKeys: {
    __typename?: "WorkspaceApiKeyConnection";
    edges: Array<{
      __typename?: "WorkspaceApiKeyEdge";
      node: {
        __typename?: "WorkspaceApiKey";
        id: string;
        name: string;
        start?: string | null;
        prefix?: string | null;
        revokedAt?: any | null;
        permissions: Array<WorkspaceApiKeyPermission>;
        createdAt: any;
        lastUsedAt?: any | null;
        expiresAt?: any | null;
        member?: {
          __typename: "WorkspaceMember";
          id: string;
          name: string;
          type: WorkspaceMemberType;
          workspaceId: string;
        } | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      endCursor?: string | null;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
      startCursor?: string | null;
    };
  };
};

export type CreateWorkspaceFileMutationVariables = Exact<{
  input: CreateWorkspaceFileInput;
}>;

export type CreateWorkspaceFileMutation = {
  __typename?: "Mutation";
  createWorkspaceFile: { __typename?: "WorkspaceFile"; id: string };
};

export type FileImportStatusQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type FileImportStatusQuery = {
  __typename?: "Query";
  currentWorkspace?: {
    __typename?: "Workspace";
    id: string;
    file?: {
      __typename?: "WorkspaceFile";
      status: FileStatus;
      url?: string | null;
    } | null;
  } | null;
};

export type WorkspaceFilesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  used?: InputMaybe<Scalars["Boolean"]["input"]>;
}>;

export type WorkspaceFilesQuery = {
  __typename?: "Query";
  currentWorkspace?: {
    __typename?: "Workspace";
    id: string;
    files: {
      __typename?: "WorkspaceFileConnection";
      edges: Array<{
        __typename?: "WorkspaceFileEdge";
        node: {
          __typename?: "WorkspaceFile";
          id: string;
          filename: string;
          url?: string | null;
          mimeType?: string | null;
          size?: number | null;
          alt?: string | null;
          isUsed: boolean;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  } | null;
};

export type UpdateWorkspaceFileMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceFileInput;
}>;

export type UpdateWorkspaceFileMutation = {
  __typename?: "Mutation";
  updateWorkspaceFile: { __typename?: "WorkspaceFile"; id: string };
};

export type DeleteWorkspaceFileMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteWorkspaceFileMutation = {
  __typename?: "Mutation";
  deleteWorkspaceFile: string;
};

export type CreateFormCustomFieldsQueryVariables = Exact<{
  ownerType: CustomFieldOwnerType;
  first: Scalars["Int"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type CreateFormCustomFieldsQuery = {
  __typename?: "Query";
  customFieldDefinitions: {
    __typename?: "CustomFieldDefinitionConnection";
    edges: Array<{
      __typename?: "CustomFieldDefinitionEdge";
      node: {
        __typename?: "CustomFieldDefinition";
        id: string;
        name: string;
        description?: string | null;
        type: CustomFieldType;
        validations: Record<string, unknown>;
        readRoles?: Array<WorkspaceRole> | null;
        writeRoles?: Array<WorkspaceRole> | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type WorkspaceIssueStatusesForSettingsQueryVariables = Exact<{
  [key: string]: never;
}>;

export type WorkspaceIssueStatusesForSettingsQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    issueStatuses: {
      __typename?: "IssueStatusConnection";
      edges: Array<{
        __typename?: "IssueStatusEdge";
        node: {
          __typename?: "IssueStatus";
          id: string;
          name: string;
          color: string;
          description?: string | null;
          type: IssueStatusType;
        };
      }>;
    };
  } | null;
};

export type CreateIssueStatusMutationVariables = Exact<{
  input: CreateIssueStatusInput;
}>;

export type CreateIssueStatusMutation = {
  __typename?: "Mutation";
  createIssueStatus: { __typename?: "IssueStatus"; id: string };
};

export type UpdateIssueStatusMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateIssueStatusInput;
}>;

export type UpdateIssueStatusMutation = {
  __typename?: "Mutation";
  updateIssueStatus: { __typename?: "IssueStatus"; id: string };
};

export type MoveIssueStatusMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: MoveIssueStatusInput;
}>;

export type MoveIssueStatusMutation = {
  __typename?: "Mutation";
  moveIssueStatus: { __typename?: "IssueStatus"; id: string };
};

export type IssueCommentsQueryVariables = Exact<{
  issueId: Scalars["ID"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
  showFiles: Scalars["Boolean"]["input"];
}>;

export type IssueCommentsQuery = {
  __typename?: "Query";
  issue: {
    __typename?: "Issue";
    id: string;
    comments: {
      __typename?: "CommentConnection";
      edges: Array<{
        __typename?: "CommentEdge";
        node: {
          __typename?: "Comment";
          id: string;
          body: string;
          createdAt: any;
          createdBy?: {
            __typename?: "WorkspaceMember";
            id: string;
            name: string;
          } | null;
          files?: {
            __typename?: "WorkspaceFileConnection";
            edges: Array<{
              __typename?: "WorkspaceFileEdge";
              node: {
                __typename?: "WorkspaceFile";
                id: string;
                filename: string;
                url?: string | null;
              };
            }>;
          };
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  };
};

export type PostIssueCommentMutationVariables = Exact<{
  input: CreateCommentInput;
}>;

export type PostIssueCommentMutation = {
  __typename?: "Mutation";
  createComment: { __typename?: "Comment"; id: string };
};

export type EditIssueCommentMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateCommentInput;
}>;

export type EditIssueCommentMutation = {
  __typename?: "Mutation";
  updateComment: { __typename?: "Comment"; id: string };
};

export type RemoveIssueCommentMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type RemoveIssueCommentMutation = {
  __typename?: "Mutation";
  deleteComment: string;
};

export type IssueAttachmentsQueryVariables = Exact<{
  issueId: Scalars["ID"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueAttachmentsQuery = {
  __typename?: "Query";
  issue: {
    __typename?: "Issue";
    id: string;
    files: {
      __typename?: "WorkspaceFileConnection";
      edges: Array<{
        __typename?: "WorkspaceFileEdge";
        node: {
          __typename?: "WorkspaceFile";
          id: string;
          filename: string;
          url?: string | null;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  };
};

export type AssignedIssueLabelsQueryVariables = Exact<{
  issueId: Scalars["ID"]["input"];
}>;

export type AssignedIssueLabelsQuery = {
  __typename?: "Query";
  issue: {
    __typename?: "Issue";
    id: string;
    labels: {
      __typename?: "IssueLabelConnection";
      edges: Array<{
        __typename?: "IssueLabelEdge";
        node: {
          __typename?: "IssueLabel";
          id: string;
          name: string;
          color: string;
        };
      }>;
    };
  };
};

export type IssueLabelChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueLabelChoicesQuery = {
  __typename?: "Query";
  labels: {
    __typename?: "IssueLabelConnection";
    edges: Array<{
      __typename?: "IssueLabelEdge";
      node: {
        __typename?: "IssueLabel";
        id: string;
        name: string;
        color: string;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type AssignIssueLabelsMutationVariables = Exact<{
  input: SetIssueLabelsInput;
}>;

export type AssignIssueLabelsMutation = {
  __typename?: "Mutation";
  setIssueLabels: Array<{
    __typename?: "IssueLabel";
    id: string;
    name: string;
    color: string;
  }>;
};

export type IssueRelationTargetChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueRelationTargetChoicesQuery = {
  __typename?: "Query";
  issues: {
    __typename?: "IssueConnection";
    edges: Array<{
      __typename?: "IssueEdge";
      node: { __typename?: "Issue"; id: string; number: number; title: string };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type CreateIssueRelationMutationVariables = Exact<{
  input: CreateIssueRelationInput;
}>;

export type CreateIssueRelationMutation = {
  __typename?: "Mutation";
  createIssueRelation: { __typename?: "IssueRelation"; id: string };
};

export type UpdateIssueRelationMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateIssueRelationInput;
}>;

export type UpdateIssueRelationMutation = {
  __typename?: "Mutation";
  updateIssueRelation: { __typename?: "IssueRelation"; id: string };
};

export type IssueRelationsQueryVariables = Exact<{
  issueId: Scalars["ID"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
  inverseAfter?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueRelationsQuery = {
  __typename?: "Query";
  issue: {
    __typename?: "Issue";
    id: string;
    relations: {
      __typename?: "IssueRelationConnection";
      edges: Array<{
        __typename?: "IssueRelationEdge";
        node: {
          __typename?: "IssueRelation";
          id: string;
          type: IssueRelationType;
          relatedIssue: {
            __typename?: "Issue";
            id: string;
            number: number;
            title: string;
            status: {
              __typename?: "IssueStatus";
              id: string;
              name: string;
              type: IssueStatusType;
            };
          };
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
    inverseRelations: {
      __typename?: "IssueRelationConnection";
      edges: Array<{
        __typename?: "IssueRelationEdge";
        node: {
          __typename?: "IssueRelation";
          id: string;
          type: IssueRelationType;
          issue: {
            __typename?: "Issue";
            id: string;
            number: number;
            title: string;
            status: {
              __typename?: "IssueStatus";
              id: string;
              name: string;
              type: IssueStatusType;
            };
          };
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  };
};

export type DeleteIssueRelationMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteIssueRelationMutation = {
  __typename?: "Mutation";
  deleteIssueRelation: string;
};

export type IssueSubIssuesQueryVariables = Exact<{
  issueId: Scalars["ID"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueSubIssuesQuery = {
  __typename?: "Query";
  issue: {
    __typename?: "Issue";
    id: string;
    summaryChildren: {
      __typename?: "IssueConnection";
      edges: Array<{
        __typename?: "IssueEdge";
        node: {
          __typename?: "Issue";
          id: string;
          status: { __typename?: "IssueStatus"; type: IssueStatusType };
        };
      }>;
    };
    children: {
      __typename?: "IssueConnection";
      edges: Array<{
        __typename?: "IssueEdge";
        node: {
          __typename?: "Issue";
          id: string;
          number: number;
          title: string;
          status: {
            __typename?: "IssueStatus";
            id: string;
            name: string;
            type: IssueStatusType;
          };
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  };
};

export type UnlinkSubIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateIssueInput;
}>;

export type UnlinkSubIssueMutation = {
  __typename?: "Mutation";
  updateIssue: { __typename?: "Issue"; id: string };
};

export type MoveSubIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: MoveIssueInput;
}>;

export type MoveSubIssueMutation = {
  __typename?: "Mutation";
  moveSubIssue: { __typename?: "Issue"; id: string };
};

export type SubIssueWorkspaceIssueStatusesQueryVariables = Exact<{
  [key: string]: never;
}>;

export type SubIssueWorkspaceIssueStatusesQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    issueStatuses: {
      __typename?: "IssueStatusConnection";
      edges: Array<{
        __typename?: "IssueStatusEdge";
        node: {
          __typename?: "IssueStatus";
          id: string;
          type: IssueStatusType;
          name: string;
        };
      }>;
    };
  } | null;
};

export type CreateSubIssueMutationVariables = Exact<{
  input: CreateIssueInput;
}>;

export type CreateSubIssueMutation = {
  __typename?: "Mutation";
  createIssue: { __typename?: "Issue"; id: string };
};

export type IssueDetailsQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
  duplicateFilter?: InputMaybe<Scalars["IssueRelationFilter"]["input"]>;
}>;

export type IssueDetailsQuery = {
  __typename?: "Query";
  issue: {
    __typename?: "Issue";
    id: string;
    title: string;
    number: number;
    description?: string | null;
    archivedAt?: any | null;
    trashedAt?: any | null;
    dueDate?: string | null;
    estimate?: number | null;
    startedAt?: any | null;
    completedAt?: any | null;
    canceledAt?: any | null;
    parent?: {
      __typename?: "Issue";
      id: string;
      number: number;
      title: string;
    } | null;
    duplicateRelations: {
      __typename?: "IssueRelationConnection";
      edges: Array<{
        __typename?: "IssueRelationEdge";
        node: {
          __typename?: "IssueRelation";
          id: string;
          relatedIssue: {
            __typename?: "Issue";
            id: string;
            number: number;
            title: string;
          };
        };
      }>;
    };
    assignee?: {
      __typename?: "WorkspaceMember";
      id: string;
      name: string;
    } | null;
    status: {
      __typename?: "IssueStatus";
      id: string;
      name: string;
      type: IssueStatusType;
    };
  };
};

export type IssueAssigneeChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
}>;

export type IssueAssigneeChoicesQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    members: {
      __typename?: "WorkspaceMemberConnection";
      edges: Array<{
        __typename?: "WorkspaceMemberEdge";
        node: { __typename?: "WorkspaceMember"; id: string; name: string };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  } | null;
};

export type IssueFilterMembersQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
}>;

export type IssueFilterMembersQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    members: {
      __typename?: "WorkspaceMemberConnection";
      edges: Array<{
        __typename?: "WorkspaceMemberEdge";
        node: { __typename?: "WorkspaceMember"; id: string; name: string };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  } | null;
};

export type IssueFilterProjectsQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueFilterProjectsQuery = {
  __typename?: "Query";
  projects: {
    __typename?: "ProjectConnection";
    edges: Array<{
      __typename?: "ProjectEdge";
      node: { __typename?: "Project"; id: string; name: string };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type IssueFilterLabelsQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueFilterLabelsQuery = {
  __typename?: "Query";
  labels: {
    __typename?: "IssueLabelConnection";
    edges: Array<{
      __typename?: "IssueLabelEdge";
      node: { __typename?: "IssueLabel"; id: string; name: string };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type IssueParentChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueParentChoicesQuery = {
  __typename?: "Query";
  issues: {
    __typename?: "IssueConnection";
    edges: Array<{
      __typename?: "IssueEdge";
      node: { __typename?: "Issue"; id: string; number: number; title: string };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type IssueWorkspaceIssueStatusesQueryVariables = Exact<{
  [key: string]: never;
}>;

export type IssueWorkspaceIssueStatusesQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    issueStatuses: {
      __typename?: "IssueStatusConnection";
      edges: Array<{
        __typename?: "IssueStatusEdge";
        node: {
          __typename?: "IssueStatus";
          id: string;
          type: IssueStatusType;
          name: string;
        };
      }>;
    };
  } | null;
};

export type WorkspaceIssueListQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  orderBy: IssueOrder;
  includeArchived: Scalars["Boolean"]["input"];
  includeTrashed: Scalars["Boolean"]["input"];
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceIssueListQuery = {
  __typename?: "Query";
  issues: {
    __typename?: "IssueConnection";
    edges: Array<{
      __typename?: "IssueEdge";
      node: {
        __typename?: "Issue";
        id: string;
        number: number;
        title: string;
        description?: string | null;
        dueDate?: string | null;
        estimate?: number | null;
        startedAt?: any | null;
        completedAt?: any | null;
        canceledAt?: any | null;
        priority?: number | null;
        assignee?: {
          __typename?: "WorkspaceMember";
          id: string;
          name: string;
        } | null;
        status: {
          __typename?: "IssueStatus";
          id: string;
          type: IssueStatusType;
          name: string;
        };
        parent?: {
          __typename?: "Issue";
          id: string;
          number: number;
          title: string;
        } | null;
        project?: { __typename?: "Project"; id: string; name: string } | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type WorkspaceIssueCountQueryVariables = Exact<{
  includeArchived: Scalars["Boolean"]["input"];
  includeTrashed: Scalars["Boolean"]["input"];
  filter?: InputMaybe<Scalars["IssueFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceIssueCountQuery = {
  __typename?: "Query";
  issuesCount: {
    __typename?: "Count";
    count: number;
    precision: CountPrecision;
  };
};

export type CreateIssueMutationVariables = Exact<{
  input: CreateIssueInput;
}>;

export type CreateIssueMutation = {
  __typename?: "Mutation";
  createIssue: { __typename?: "Issue"; id: string };
};

export type UpdateIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateIssueInput;
}>;

export type UpdateIssueMutation = {
  __typename?: "Mutation";
  updateIssue: { __typename?: "Issue"; id: string };
};

export type ArchiveIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type ArchiveIssueMutation = {
  __typename?: "Mutation";
  archiveIssue: { __typename?: "Issue"; id: string };
};

export type MoveIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: MoveIssueInput;
}>;

export type MoveIssueMutation = {
  __typename?: "Mutation";
  moveIssue: { __typename?: "Issue"; id: string };
};

export type UnarchiveIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type UnarchiveIssueMutation = {
  __typename?: "Mutation";
  unarchiveIssue: { __typename?: "Issue"; id: string };
};

export type DeleteIssueMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteIssueMutation = {
  __typename?: "Mutation";
  deleteIssue: string;
};

export type IssueProjectChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type IssueProjectChoicesQuery = {
  __typename?: "Query";
  projects: {
    __typename?: "ProjectConnection";
    edges: Array<{
      __typename?: "ProjectEdge";
      node: { __typename?: "Project"; id: string; name: string };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type WorkspaceLabelsQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceLabelsQuery = {
  __typename?: "Query";
  labels: {
    __typename?: "IssueLabelConnection";
    edges: Array<{
      __typename?: "IssueLabelEdge";
      node: {
        __typename?: "IssueLabel";
        id: string;
        name: string;
        color: string;
        description?: string | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type CreateWorkspaceLabelMutationVariables = Exact<{
  input: CreateLabelInput;
}>;

export type CreateWorkspaceLabelMutation = {
  __typename?: "Mutation";
  createLabel: { __typename?: "IssueLabel"; id: string };
};

export type UpdateWorkspaceLabelMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateLabelInput;
}>;

export type UpdateWorkspaceLabelMutation = {
  __typename?: "Mutation";
  updateLabel: { __typename?: "IssueLabel"; id: string };
};

export type DeleteWorkspaceLabelMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteWorkspaceLabelMutation = {
  __typename?: "Mutation";
  deleteLabel: string;
};

export type GetCurrentWorkspaceFromWorkspaceLayoutQueryVariables = Exact<{
  workspaceSlug: Scalars["String"]["input"];
}>;

export type GetCurrentWorkspaceFromWorkspaceLayoutQuery = {
  __typename?: "Query";
  workspace?: {
    __typename?: "Workspace";
    id: string;
    name: string;
    slug: string;
    language: string;
    timezone: string;
    createdAt: any;
    updatedAt: any;
  } | null;
  currentWorkspaceMember?: {
    __typename?: "WorkspaceMember";
    workspaceId: string;
    id: string;
    roles: Array<WorkspaceRole>;
    permissions: Array<WorkspacePermission>;
    type: WorkspaceMemberType;
    status: WorkspaceMemberStatus;
    name: string;
    email?: string | null;
  } | null;
  currentAbilityRules: Array<{
    __typename?: "AuthAbilityRuleType";
    actions: Array<string>;
    subjects: Array<string>;
    fields?: Array<string> | null;
    conditions?: Record<string, unknown> | null;
    inverted: boolean;
    reason?: string | null;
  }>;
};

export type SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
    input: SetWorkspaceMemberPermissionsInput;
  }>;

export type SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutation = {
  __typename?: "Mutation";
  setWorkspaceMemberPermissions: {
    __typename?: "SetWorkspaceMemberPermissionsPayload";
    id: string;
  };
};

export type UpdateWorkspaceMemberFromWorkspaceMemberRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
    input: UpdateWorkspaceMemberInput;
  }>;

export type UpdateWorkspaceMemberFromWorkspaceMemberRouteMutation = {
  __typename?: "Mutation";
  updateWorkspaceMember?: {
    __typename?: "UpdateWorkspaceMemberPayload";
    id: string;
  } | null;
};

export type SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
    input: SetWorkspaceMemberRolesInput;
  }>;

export type SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutation = {
  __typename?: "Mutation";
  setWorkspaceMemberRoles: {
    __typename?: "SetWorkspaceMemberRolesPayload";
    id: string;
  };
};

export type GetWorkspaceMemberNeighborsQueryVariables = Exact<{
  cursor: Scalars["String"]["input"];
  query?: InputMaybe<Scalars["String"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
  orderBy?: InputMaybe<WorkspaceMemberOrder>;
}>;

export type GetWorkspaceMemberNeighborsQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    previous: {
      __typename?: "WorkspaceMemberConnection";
      edges: Array<{
        __typename?: "WorkspaceMemberEdge";
        cursor: string;
        node: { __typename?: "WorkspaceMember"; id: string };
      }>;
    };
    next: {
      __typename?: "WorkspaceMemberConnection";
      edges: Array<{
        __typename?: "WorkspaceMemberEdge";
        cursor: string;
        node: { __typename?: "WorkspaceMember"; id: string };
      }>;
    };
  } | null;
};

export type GetWorkspaceMemberFromWorkspaceMemberRouteQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type GetWorkspaceMemberFromWorkspaceMemberRouteQuery = {
  __typename?: "Query";
  workspaceMember?: {
    __typename?: "WorkspaceMember";
    workspaceId: string;
    id: string;
    roles: Array<WorkspaceRole>;
    permissions: Array<WorkspacePermission>;
    type: WorkspaceMemberType;
    status: WorkspaceMemberStatus;
    name: string;
    email?: string | null;
    createdAt: any;
    updatedAt: any;
  } | null;
  workspaceRoles: Array<{
    __typename?: "WorkspaceRoleOption";
    role: WorkspaceRole;
    grantable: boolean;
  }>;
  workspacePermissions: Array<{
    __typename?: "WorkspacePermissionOption";
    permission: WorkspacePermission;
    grantable: boolean;
  }>;
};

export type RemoveWorkspaceMemberFromWorkspaceMemberRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
  }>;

export type RemoveWorkspaceMemberFromWorkspaceMemberRouteMutation = {
  __typename?: "Mutation";
  removeWorkspaceMember: {
    __typename?: "RemoveWorkspaceMemberPayload";
    id: string;
  };
};

export type UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
    input: UpdateWorkspaceMemberInput;
  }>;

export type UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutation = {
  __typename?: "Mutation";
  updateWorkspaceMember?: {
    __typename?: "UpdateWorkspaceMemberPayload";
    id: string;
  } | null;
};

export type GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQueryVariables =
  Exact<{ [key: string]: never }>;

export type GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQuery =
  {
    __typename?: "Query";
    workspaceRoles: Array<{
      __typename?: "WorkspaceRoleOption";
      role: WorkspaceRole;
      grantable: boolean;
    }>;
    workspacePermissions: Array<{
      __typename?: "WorkspacePermissionOption";
      permission: WorkspacePermission;
      grantable: boolean;
    }>;
  };

export type GetRolesFromInviteWorkspaceMemberRouteQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetRolesFromInviteWorkspaceMemberRouteQuery = {
  __typename?: "Query";
  workspaceRoles: Array<{
    __typename?: "WorkspaceRoleOption";
    role: WorkspaceRole;
    grantable: boolean;
  }>;
};

export type CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutationVariables =
  Exact<{
    input: CreateWorkspaceInvitationInput;
  }>;

export type CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutation = {
  __typename?: "Mutation";
  createWorkspaceInvitation: {
    __typename?: "CreateWorkspaceInvitationPayload";
    id: string;
  };
};

export type GetWorkspaceMembersFromWorkspaceMembersRouteQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  before?: InputMaybe<Scalars["String"]["input"]>;
  first?: InputMaybe<Scalars["Int"]["input"]>;
  last?: InputMaybe<Scalars["Int"]["input"]>;
  filter?: InputMaybe<Scalars["WorkspaceMemberFilter"]["input"]>;
  orderBy?: InputMaybe<WorkspaceMemberOrder>;
  query?: InputMaybe<Scalars["String"]["input"]>;
  invitationFirst?: InputMaybe<Scalars["Int"]["input"]>;
  invitationLast?: InputMaybe<Scalars["Int"]["input"]>;
  invitationAfter?: InputMaybe<Scalars["String"]["input"]>;
  invitationBefore?: InputMaybe<Scalars["String"]["input"]>;
  invitationFilter?: InputMaybe<Scalars["WorkspaceInvitationFilter"]["input"]>;
  includeWorkspaceInvitations?: Scalars["Boolean"]["input"];
}>;

export type GetWorkspaceMembersFromWorkspaceMembersRouteQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    members: {
      __typename?: "WorkspaceMemberConnection";
      edges: Array<{
        __typename?: "WorkspaceMemberEdge";
        node: {
          __typename?: "WorkspaceMember";
          workspaceId: string;
          id: string;
          roles: Array<WorkspaceRole>;
          status: WorkspaceMemberStatus;
          type: WorkspaceMemberType;
          createdAt: any;
          name: string;
          email?: string | null;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        endCursor?: string | null;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
        startCursor?: string | null;
      };
    };
    invitations?: {
      __typename?: "WorkspaceInvitationConnection";
      edges: Array<{
        __typename?: "WorkspaceInvitationEdge";
        node: {
          __typename?: "WorkspaceInvitation";
          workspaceId: string;
          id: string;
          email: string;
          roles: Array<WorkspaceRole>;
          status: WorkspaceInvitationStatus;
          expiresAt: any;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        endCursor?: string | null;
        startCursor?: string | null;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
  } | null;
};

export type CancelWorkspaceInvitationFromWorkspaceMembersRouteMutationVariables =
  Exact<{
    id: Scalars["ID"]["input"];
  }>;

export type CancelWorkspaceInvitationFromWorkspaceMembersRouteMutation = {
  __typename?: "Mutation";
  cancelWorkspaceInvitation: {
    __typename?: "CancelWorkspaceInvitationPayload";
    id: string;
  };
};

export type WorkspaceProjectLabelsQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceProjectLabelsQuery = {
  __typename?: "Query";
  labels: {
    __typename?: "ProjectLabelConnection";
    edges: Array<{
      __typename?: "ProjectLabelEdge";
      node: {
        __typename?: "ProjectLabel";
        id: string;
        name: string;
        color: string;
        description?: string | null;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type CreateWorkspaceProjectLabelMutationVariables = Exact<{
  input: CreateProjectLabelInput;
}>;

export type CreateWorkspaceProjectLabelMutation = {
  __typename?: "Mutation";
  createProjectLabel: { __typename?: "ProjectLabel"; id: string };
};

export type UpdateWorkspaceProjectLabelMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateProjectLabelInput;
}>;

export type UpdateWorkspaceProjectLabelMutation = {
  __typename?: "Mutation";
  updateProjectLabel: { __typename?: "ProjectLabel"; id: string };
};

export type DeleteWorkspaceProjectLabelMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteWorkspaceProjectLabelMutation = {
  __typename?: "Mutation";
  deleteProjectLabel: string;
};

export type WorkspaceProjectStatusesForSettingsQueryVariables = Exact<{
  [key: string]: never;
}>;

export type WorkspaceProjectStatusesForSettingsQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    projectStatuses: {
      __typename?: "ProjectStatusConnection";
      edges: Array<{
        __typename?: "ProjectStatusEdge";
        node: {
          __typename?: "ProjectStatus";
          id: string;
          name: string;
          color: string;
          description?: string | null;
          type: ProjectStatusType;
          indefinite: boolean;
          archivedAt?: any | null;
        };
      }>;
    };
  } | null;
};

export type CreateProjectStatusMutationVariables = Exact<{
  input: CreateProjectStatusInput;
}>;

export type CreateProjectStatusMutation = {
  __typename?: "Mutation";
  createProjectStatus: { __typename?: "ProjectStatus"; id: string };
};

export type UpdateProjectStatusMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateProjectStatusInput;
}>;

export type UpdateProjectStatusMutation = {
  __typename?: "Mutation";
  updateProjectStatus: { __typename?: "ProjectStatus"; id: string };
};

export type MoveProjectStatusMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: MoveProjectStatusInput;
}>;

export type MoveProjectStatusMutation = {
  __typename?: "Mutation";
  moveProjectStatus: { __typename?: "ProjectStatus"; id: string };
};

export type ArchiveProjectStatusMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type ArchiveProjectStatusMutation = {
  __typename?: "Mutation";
  archiveProjectStatus: { __typename?: "ProjectStatus"; id: string };
};

export type RestoreProjectStatusMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type RestoreProjectStatusMutation = {
  __typename?: "Mutation";
  unarchiveProjectStatus: { __typename?: "ProjectStatus"; id: string };
};

export type WorkspaceProjectQueryVariables = Exact<{
  projectId: Scalars["ID"]["input"];
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceProjectQuery = {
  __typename?: "Query";
  project?: {
    __typename?: "Project";
    id: string;
    name: string;
    description?: string | null;
    startDate?: string | null;
    targetDate?: string | null;
    priority?: number | null;
    archivedAt?: any | null;
    trashedAt?: any | null;
    status: {
      __typename?: "ProjectStatus";
      id: string;
      name: string;
      color: string;
      type: ProjectStatusType;
    };
    issues: {
      __typename?: "IssueConnection";
      edges: Array<{
        __typename?: "IssueEdge";
        node: {
          __typename?: "Issue";
          id: string;
          number: number;
          title: string;
        };
      }>;
      pageInfo: {
        __typename?: "PageInfo";
        hasNextPage: boolean;
        endCursor?: string | null;
      };
    };
  } | null;
};

export type CreateProjectMutationVariables = Exact<{
  input: CreateProjectInput;
}>;

export type CreateProjectMutation = {
  __typename?: "Mutation";
  createProject: { __typename?: "Project"; id: string };
};

export type UpdateProjectMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateProjectInput;
}>;

export type UpdateProjectMutation = {
  __typename?: "Mutation";
  updateProject: { __typename?: "Project"; id: string };
};

export type AssignedProjectLabelsQueryVariables = Exact<{
  projectId: Scalars["ID"]["input"];
}>;

export type AssignedProjectLabelsQuery = {
  __typename?: "Query";
  project?: {
    __typename?: "Project";
    id: string;
    labels: {
      __typename?: "ProjectLabelConnection";
      edges: Array<{
        __typename?: "ProjectLabelEdge";
        node: {
          __typename?: "ProjectLabel";
          id: string;
          name: string;
          color: string;
        };
      }>;
    };
  } | null;
};

export type ProjectLabelChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type ProjectLabelChoicesQuery = {
  __typename?: "Query";
  labels: {
    __typename?: "ProjectLabelConnection";
    edges: Array<{
      __typename?: "ProjectLabelEdge";
      node: {
        __typename?: "ProjectLabel";
        id: string;
        name: string;
        color: string;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type AssignProjectLabelsMutationVariables = Exact<{
  input: SetProjectLabelsInput;
}>;

export type AssignProjectLabelsMutation = {
  __typename?: "Mutation";
  setProjectLabels: Array<{
    __typename?: "ProjectLabel";
    id: string;
    name: string;
    color: string;
  }>;
};

export type WorkspaceProjectStatusOptionsQueryVariables = Exact<{
  includeArchived: Scalars["Boolean"]["input"];
}>;

export type WorkspaceProjectStatusOptionsQuery = {
  __typename?: "Query";
  selectedWorkspace?: {
    __typename?: "Workspace";
    id: string;
    projectStatuses: {
      __typename?: "ProjectStatusConnection";
      edges: Array<{
        __typename?: "ProjectStatusEdge";
        node: {
          __typename?: "ProjectStatus";
          id: string;
          name: string;
          type: ProjectStatusType;
        };
      }>;
    };
  } | null;
};

export type WorkspaceProjectsQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
  includeTrashed: Scalars["Boolean"]["input"];
  includeArchived: Scalars["Boolean"]["input"];
  filter?: InputMaybe<Scalars["ProjectFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceProjectsQuery = {
  __typename?: "Query";
  projects: {
    __typename?: "ProjectConnection";
    edges: Array<{
      __typename?: "ProjectEdge";
      node: {
        __typename?: "Project";
        id: string;
        name: string;
        description?: string | null;
        status: {
          __typename?: "ProjectStatus";
          id: string;
          name: string;
          color: string;
          type: ProjectStatusType;
        };
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type WorkspaceProjectCountQueryVariables = Exact<{
  includeTrashed: Scalars["Boolean"]["input"];
  includeArchived: Scalars["Boolean"]["input"];
  filter?: InputMaybe<Scalars["ProjectFilter"]["input"]>;
  query?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type WorkspaceProjectCountQuery = {
  __typename?: "Query";
  projectsCount: {
    __typename?: "Count";
    count: number;
    precision: CountPrecision;
  };
};

export type ArchiveProjectMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type ArchiveProjectMutation = {
  __typename?: "Mutation";
  archiveProject: { __typename?: "Project"; id: string };
};

export type DeleteProjectMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteProjectMutation = {
  __typename?: "Mutation";
  deleteProject: string;
};

export type UnarchiveProjectMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type UnarchiveProjectMutation = {
  __typename?: "Mutation";
  unarchiveProject: { __typename?: "Project"; id: string };
};

export type UpdateWorkspaceFromSettingsRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceInput;
}>;

export type UpdateWorkspaceFromSettingsRouteMutation = {
  __typename?: "Mutation";
  updateWorkspace: { __typename?: "UpdateWorkspacePayload"; id: string };
};

export type DeleteWorkspaceFromSettingsRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteWorkspaceFromSettingsRouteMutation = {
  __typename?: "Mutation";
  deleteWorkspace: { __typename?: "DeleteWorkspacePayload"; id: string };
};

export type LeaveWorkspaceFromSettingsRouteMutationVariables = Exact<{
  [key: string]: never;
}>;

export type LeaveWorkspaceFromSettingsRouteMutation = {
  __typename?: "Mutation";
  leaveWorkspace: { __typename?: "LeaveWorkspacePayload"; memberId: string };
};

export type GetFirstWorkspaceFromWorkspacesRouteQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetFirstWorkspaceFromWorkspacesRouteQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    workspaces: {
      __typename?: "WorkspaceConnection";
      edges: Array<{
        __typename?: "WorkspaceEdge";
        node: { __typename?: "Workspace"; id: string; slug: string };
      }>;
    };
  } | null;
};

export type SignInFromLoginFormMutationVariables = Exact<{
  input: AuthSignInInput;
}>;

export type SignInFromLoginFormMutation = {
  __typename?: "Mutation";
  signIn: {
    __typename?: "AuthSignInResultType";
    user: { __typename?: "User"; id: string };
  };
};

export type SignUpFromLoginFormMutationVariables = Exact<{
  input: AuthSignUpInput;
}>;

export type SignUpFromLoginFormMutation = {
  __typename?: "Mutation";
  signUp: { __typename?: "SignUpPayload"; id: string };
};

export type GetSocialProvidersFromLoginFormQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetSocialProvidersFromLoginFormQuery = {
  __typename?: "Query";
  socialProviders: Array<{
    __typename?: "AuthSocialProviderType";
    id: string;
    name: string;
  }>;
};

export type SignInSocialFromLoginFormMutationVariables = Exact<{
  input: AuthSignInSocialInput;
}>;

export type SignInSocialFromLoginFormMutation = {
  __typename?: "Mutation";
  signInSocial: {
    __typename?: "AuthSignInSocialResultType";
    redirect: boolean;
    url?: string | null;
  };
};

export type RequestPasswordResetFromForgotPasswordMutationVariables = Exact<{
  input: AuthRequestPasswordResetInput;
}>;

export type RequestPasswordResetFromForgotPasswordMutation = {
  __typename?: "Mutation";
  requestPasswordReset: {
    __typename?: "AuthRequestPasswordResetResultType";
    status: boolean;
  };
};

export type GetCurrentUserFromAuthLayoutQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetCurrentUserFromAuthLayoutQuery = {
  __typename?: "Query";
  currentUser?: { __typename?: "User"; id: string } | null;
};

export type ResetPasswordFromResetPasswordMutationVariables = Exact<{
  input: AuthResetPasswordInput;
}>;

export type ResetPasswordFromResetPasswordMutation = {
  __typename?: "Mutation";
  resetPassword: boolean;
};

export type SendVerificationEmailFromVerifyEmailMutationVariables = Exact<{
  input: AuthSendVerificationEmailInput;
}>;

export type SendVerificationEmailFromVerifyEmailMutation = {
  __typename?: "Mutation";
  sendVerificationEmail: boolean;
};

export type GetCurrentUserFromInviteRouteQueryVariables = Exact<{
  [key: string]: never;
}>;

export type GetCurrentUserFromInviteRouteQuery = {
  __typename?: "Query";
  currentUser?: {
    __typename?: "User";
    id: string;
    name: string;
    email: string;
  } | null;
};

export type GetWorkspaceInvitationFromInviteRouteQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type GetWorkspaceInvitationFromInviteRouteQuery = {
  __typename?: "Query";
  workspaceInvitation?: {
    __typename?: "WorkspaceInvitation";
    workspaceId: string;
    id: string;
    email: string;
    roles: Array<WorkspaceRole>;
    status: WorkspaceInvitationStatus;
    expiresAt: any;
    workspace: {
      __typename?: "Workspace";
      id: string;
      slug: string;
      name: string;
    };
  } | null;
};

export type AcceptWorkspaceInvitationFromInviteRouteMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type AcceptWorkspaceInvitationFromInviteRouteMutation = {
  __typename?: "Mutation";
  acceptWorkspaceInvitation: {
    __typename?: "AcceptWorkspaceInvitationPayload";
    id: string;
    memberId: string;
    workspaceId: string;
  };
};

export type AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutationVariables =
  Exact<{
    input: AddWorkspaceMemberInput;
  }>;

export type AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutation = {
  __typename?: "Mutation";
  addWorkspaceMember: { __typename?: "AddWorkspaceMemberPayload"; id: string };
};

export type RevokeUserApiKeyMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type RevokeUserApiKeyMutation = {
  __typename?: "Mutation";
  revokeUserApiKey: {
    __typename?: "UserApiKey";
    id: string;
    revokedAt?: any | null;
  };
};

export type RevokeWorkspaceApiKeyMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type RevokeWorkspaceApiKeyMutation = {
  __typename?: "Mutation";
  revokeWorkspaceApiKey: {
    __typename?: "WorkspaceApiKey";
    id: string;
    revokedAt?: any | null;
  };
};

export type UpdateUserApiKeyMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateUserApiKeyInput;
}>;

export type UpdateUserApiKeyMutation = {
  __typename?: "Mutation";
  updateUserApiKey: {
    __typename?: "UserApiKey";
    id: string;
    name: string;
    start?: string | null;
    prefix?: string | null;
    revokedAt?: any | null;
    permissions: Array<UserApiKeyPermission>;
    createdAt: any;
    lastUsedAt?: any | null;
    expiresAt?: any | null;
  };
};

export type UpdateWorkspaceApiKeyMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateWorkspaceApiKeyInput;
}>;

export type UpdateWorkspaceApiKeyMutation = {
  __typename?: "Mutation";
  updateWorkspaceApiKey: {
    __typename?: "WorkspaceApiKey";
    id: string;
    name: string;
    start?: string | null;
    prefix?: string | null;
    revokedAt?: any | null;
    permissions: Array<WorkspaceApiKeyPermission>;
    createdAt: any;
    lastUsedAt?: any | null;
    expiresAt?: any | null;
  };
};

export type SystemAccountPermissionChoicesQueryVariables = Exact<{
  [key: string]: never;
}>;

export type SystemAccountPermissionChoicesQuery = {
  __typename?: "Query";
  systemAccountPermissions: Array<{
    __typename?: "SystemAccountPermissionOption";
    permission: SystemAccountPermission;
    grantable: boolean;
    default: boolean;
  }>;
};

export type ManagedSystemAccountQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type ManagedSystemAccountQuery = {
  __typename?: "Query";
  systemAccount?: {
    __typename?: "SystemAccount";
    id: string;
    name: string;
    enabled: boolean;
    permissions: Array<SystemAccountPermission>;
    createdById?: string | null;
    createdAt: any;
    updatedAt: any;
  } | null;
};

export type CreateManagedSystemAccountMutationVariables = Exact<{
  input: CreateSystemAccountInput;
}>;

export type CreateManagedSystemAccountMutation = {
  __typename?: "Mutation";
  createSystemAccount: { __typename?: "SystemAccount"; id: string };
};

export type UpdateManagedSystemAccountMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateSystemAccountInput;
}>;

export type UpdateManagedSystemAccountMutation = {
  __typename?: "Mutation";
  updateSystemAccount: { __typename?: "SystemAccount"; id: string };
};

export type DeleteManagedSystemAccountMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type DeleteManagedSystemAccountMutation = {
  __typename?: "Mutation";
  deleteSystemAccount: { __typename?: "SystemAccount"; id: string };
};

export type CreateSystemApiKeyMutationVariables = Exact<{
  input: CreateSystemApiKeyInput;
}>;

export type CreateSystemApiKeyMutation = {
  __typename?: "Mutation";
  createSystemApiKey: {
    __typename?: "CreateSystemApiKeyResult";
    apiKey: string;
    entity: { __typename?: "SystemApiKey"; id: string };
  };
};

export type SystemApiKeyQueryVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type SystemApiKeyQuery = {
  __typename?: "Query";
  systemApiKey?: {
    __typename?: "SystemApiKey";
    id: string;
    name: string;
    revokedAt?: any | null;
    permissions: Array<SystemApiKeyPermission>;
    prefix?: string | null;
    start?: string | null;
    createdAt: any;
    updatedAt: any;
    lastUsedAt?: any | null;
    expiresAt?: any | null;
    systemAccount?: {
      __typename: "SystemAccount";
      id: string;
      name: string;
    } | null;
  } | null;
};

export type UpdateSystemApiKeyMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
  input: UpdateSystemApiKeyInput;
}>;

export type UpdateSystemApiKeyMutation = {
  __typename?: "Mutation";
  updateSystemApiKey: { __typename?: "SystemApiKey"; id: string };
};

export type SystemKeyPermissionChoicesQueryVariables = Exact<{
  systemAccountId?: InputMaybe<Scalars["ID"]["input"]>;
  apiKeyId?: InputMaybe<Scalars["ID"]["input"]>;
}>;

export type SystemKeyPermissionChoicesQuery = {
  __typename?: "Query";
  systemApiKeyPermissions: Array<{
    __typename?: "SystemApiKeyPermissionOption";
    permission: SystemApiKeyPermission;
    grantable: boolean;
    default: boolean;
  }>;
};

export type SystemKeyAccountChoicesQueryVariables = Exact<{
  after?: InputMaybe<Scalars["String"]["input"]>;
}>;

export type SystemKeyAccountChoicesQuery = {
  __typename?: "Query";
  systemAccounts: {
    __typename?: "SystemAccountConnection";
    edges: Array<{
      __typename?: "SystemAccountEdge";
      node: {
        __typename?: "SystemAccount";
        id: string;
        name: string;
        apiKeyPermissions: Array<{
          __typename?: "SystemApiKeyPermissionOption";
          permission: SystemApiKeyPermission;
          grantable: boolean;
          default: boolean;
        }>;
      };
    }>;
    pageInfo: {
      __typename?: "PageInfo";
      hasNextPage: boolean;
      endCursor?: string | null;
    };
  };
};

export type RevokeSystemApiKeyMutationVariables = Exact<{
  id: Scalars["ID"]["input"];
}>;

export type RevokeSystemApiKeyMutation = {
  __typename?: "Mutation";
  revokeSystemApiKey: {
    __typename?: "SystemApiKey";
    id: string;
    revokedAt?: any | null;
  };
};

export type GetPasswordPolicyQueryVariables = Exact<{ [key: string]: never }>;

export type GetPasswordPolicyQuery = {
  __typename?: "Query";
  passwordPolicy: {
    __typename?: "PasswordPolicy";
    minLength: number;
    maxLength: number;
  };
};

export type RequestTemporaryUploadMutationVariables = Exact<{
  input: Array<TemporaryFileUploadInput> | TemporaryFileUploadInput;
}>;

export type RequestTemporaryUploadMutation = {
  __typename?: "Mutation";
  createTemporaryFileUploads: Array<{
    __typename?: "TemporaryFileUpload";
    url: string;
    resourceUrl: string;
    fields: Array<{
      __typename?: "TemporaryFileUploadField";
      name: string;
      value: string;
    }>;
  }>;
};

export const SystemApiKeysDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "systemApiKeys" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "SystemApiKeyFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "SystemApiKeyOrder" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemApiKeys" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "first" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "last" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "last" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "before" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "before" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "systemAccount" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "__typename" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "revokedAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "permissions" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "prefix" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "start" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "createdAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "lastUsedAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "expiresAt" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasPreviousPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "startCursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<SystemApiKeysQuery, SystemApiKeysQueryVariables>;
export const ManagedSystemAccountsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "managedSystemAccounts" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "SystemAccountFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "SystemAccountOrder" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemAccounts" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "first" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "last" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "last" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "before" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "before" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "enabled" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "permissions" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "createdAt" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasPreviousPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "startCursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ManagedSystemAccountsQuery,
  ManagedSystemAccountsQueryVariables
>;
export const GetAdminUserNeighborsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getAdminUserNeighbors" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "cursor" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "String" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserOrder" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            alias: { kind: "Name", value: "previous" },
            name: { kind: "Name", value: "users" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "last" },
                value: { kind: "IntValue", value: "1" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "before" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "cursor" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "cursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "next" },
            name: { kind: "Name", value: "users" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "1" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "cursor" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "cursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetAdminUserNeighborsQuery,
  GetAdminUserNeighborsQueryVariables
>;
export const GetUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "sessionsAfter" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeSessions" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
          defaultValue: { kind: "BooleanValue", value: false },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeRoles" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
          defaultValue: { kind: "BooleanValue", value: false },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includePermissions" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
          defaultValue: { kind: "BooleanValue", value: false },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "user" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "email" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "emailVerified" },
                },
                { kind: "Field", name: { kind: "Name", value: "image" } },
                { kind: "Field", name: { kind: "Name", value: "roles" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "banned" } },
                { kind: "Field", name: { kind: "Name", value: "banReason" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "banExpiresAt" },
                },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "sessions" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "sessionsAfter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "ObjectValue",
                        fields: [
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "field" },
                            value: { kind: "EnumValue", value: "CREATED_AT" },
                          },
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "direction" },
                            value: { kind: "EnumValue", value: "DESC" },
                          },
                        ],
                      },
                    },
                  ],
                  directives: [
                    {
                      kind: "Directive",
                      name: { kind: "Name", value: "include" },
                      arguments: [
                        {
                          kind: "Argument",
                          name: { kind: "Name", value: "if" },
                          value: {
                            kind: "Variable",
                            name: { kind: "Name", value: "includeSessions" },
                          },
                        },
                      ],
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "expiresAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "ipAddress" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "userAgent" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "userRoles" },
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "includeRoles" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "role" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "userPermissions" },
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "includePermissions" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetUserFromUserRouteQuery,
  GetUserFromUserRouteQueryVariables
>;
export const UpdateManagedUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateManagedUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateUserInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateManagedUserFromUserRouteMutation,
  UpdateManagedUserFromUserRouteMutationVariables
>;
export const SetUserPermissionsFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "setUserPermissionsFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetUserPermissionsInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setUserPermissions" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetUserPermissionsFromUserRouteMutation,
  SetUserPermissionsFromUserRouteMutationVariables
>;
export const SetUserRolesFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "setUserRolesFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetUserRolesInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setUserRoles" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetUserRolesFromUserRouteMutation,
  SetUserRolesFromUserRouteMutationVariables
>;
export const BanUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "banUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "BanUserInput" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "banUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  BanUserFromUserRouteMutation,
  BanUserFromUserRouteMutationVariables
>;
export const UnbanUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "unbanUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "unbanUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnbanUserFromUserRouteMutation,
  UnbanUserFromUserRouteMutationVariables
>;
export const SetUserPasswordFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "setUserPasswordFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetUserPasswordInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setUserPassword" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetUserPasswordFromUserRouteMutation,
  SetUserPasswordFromUserRouteMutationVariables
>;
export const RevokeUserSessionFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeUserSessionFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "userId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeSession" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "userId" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "userId" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeUserSessionFromUserRouteMutation,
  RevokeUserSessionFromUserRouteMutationVariables
>;
export const RevokeUserSessionsFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeUserSessionsFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "userId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeUserSessions" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "userId" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "userId" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeUserSessionsFromUserRouteMutation,
  RevokeUserSessionsFromUserRouteMutationVariables
>;
export const DeleteUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "deleteUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteUserFromUserRouteMutation,
  DeleteUserFromUserRouteMutationVariables
>;
export const ImpersonateUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "impersonateUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "impersonateUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ImpersonateUserFromUserRouteMutation,
  ImpersonateUserFromUserRouteMutationVariables
>;
export const CreateUserFromCreateUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "createUserFromCreateUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateUserInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateUserFromCreateUserRouteMutation,
  CreateUserFromCreateUserRouteMutationVariables
>;
export const GetUsersFromUsersRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getUsersFromUsersRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserOrder" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "users" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "first" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "last" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "last" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "before" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "before" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "email" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "emailVerified" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "banned" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "createdAt" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasPreviousPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "startCursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetUsersFromUsersRouteQuery,
  GetUsersFromUsersRouteQueryVariables
>;
export const SignOutFromSidebarUserDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "signOutFromSidebarUser" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "signOut" } },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SignOutFromSidebarUserMutation,
  SignOutFromSidebarUserMutationVariables
>;
export const GetWorkspacesFromWorkspaceSwitcherDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspacesFromWorkspaceSwitcher" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceOrder" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "workspaces" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "first" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "before" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "slug" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspacesFromWorkspaceSwitcherQuery,
  GetWorkspacesFromWorkspaceSwitcherQueryVariables
>;
export const GetCurrentUserFromAuthenticatedRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getCurrentUserFromAuthenticatedRoute" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "email" } },
                { kind: "Field", name: { kind: "Name", value: "language" } },
                { kind: "Field", name: { kind: "Name", value: "timezone" } },
                { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentSession" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "impersonatedById" },
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentAbilityRules" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "actions" } },
                { kind: "Field", name: { kind: "Name", value: "subjects" } },
                { kind: "Field", name: { kind: "Name", value: "fields" } },
                { kind: "Field", name: { kind: "Name", value: "conditions" } },
                { kind: "Field", name: { kind: "Name", value: "inverted" } },
                { kind: "Field", name: { kind: "Name", value: "reason" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetCurrentUserFromAuthenticatedRouteQuery,
  GetCurrentUserFromAuthenticatedRouteQueryVariables
>;
export const StopImpersonatingFromAuthenticatedRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "stopImpersonatingFromAuthenticatedRoute" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "stopImpersonating" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  StopImpersonatingFromAuthenticatedRouteMutation,
  StopImpersonatingFromAuthenticatedRouteMutationVariables
>;
export const OauthConsentWorkspacesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "oauthConsentWorkspaces" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "oauthScopes" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "scope" } },
                { kind: "Field", name: { kind: "Name", value: "value" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "workspaces" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "50" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "slug" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  OauthConsentWorkspacesQuery,
  OauthConsentWorkspacesQueryVariables
>;
export const GetUserApiKeyDetailsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getUserApiKeyDetails" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "userApiKeyPermissions" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
                { kind: "Field", name: { kind: "Name", value: "default" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "apiKey" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "id" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "id" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "start" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "prefix" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "revokedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "permissions" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "createdAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "updatedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "lastUsedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "expiresAt" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetUserApiKeyDetailsQuery,
  GetUserApiKeyDetailsQueryVariables
>;
export const GetUserApiKeyNeighborsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getUserApiKeyNeighbors" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "cursor" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "String" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserApiKeyFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserApiKeyOrder" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  alias: { kind: "Name", value: "previous" },
                  name: { kind: "Name", value: "apiKeys" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: { kind: "IntValue", value: "1" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "cursor" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "cursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  alias: { kind: "Name", value: "next" },
                  name: { kind: "Name", value: "apiKeys" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "1" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "cursor" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "cursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetUserApiKeyNeighborsQuery,
  GetUserApiKeyNeighborsQueryVariables
>;
export const CreateUserApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "createUserApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateUserApiKeyInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createUserApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "apiKey" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "entity" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "start" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "prefix" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "revokedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "permissions" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "createdAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "lastUsedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "expiresAt" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateUserApiKeyMutation,
  CreateUserApiKeyMutationVariables
>;
export const GetUserApiKeyOptionsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getUserApiKeyOptions" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "userApiKeyPermissions" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
                { kind: "Field", name: { kind: "Name", value: "default" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetUserApiKeyOptionsQuery,
  GetUserApiKeyOptionsQueryVariables
>;
export const GetUserApiKeysDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getUserApiKeys" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserApiKeyFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "UserApiKeyOrder" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "apiKeys" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "before" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "first" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "last" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "start" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "prefix" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "revokedAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "permissions",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "lastUsedAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "expiresAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetUserApiKeysQuery, GetUserApiKeysQueryVariables>;
export const UpdateUserFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateUserFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthUpdateUserInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateCurrentUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateUserFromUserRouteMutation,
  UpdateUserFromUserRouteMutationVariables
>;
export const ChangeEmailFromUserRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "changeEmailFromUserRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthChangeEmailInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "changeCurrentUserEmail" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ChangeEmailFromUserRouteMutation,
  ChangeEmailFromUserRouteMutationVariables
>;
export const ChangePasswordFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "changePasswordFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthChangePasswordInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "changeCurrentUserPassword" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "token" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ChangePasswordFromUserSecurityMutation,
  ChangePasswordFromUserSecurityMutationVariables
>;
export const GetSessionsFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getSessionsFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "sessions" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "ObjectValue",
                        fields: [
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "field" },
                            value: { kind: "EnumValue", value: "CREATED_AT" },
                          },
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "direction" },
                            value: { kind: "EnumValue", value: "DESC" },
                          },
                        ],
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "current" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "expiresAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "ipAddress" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "userAgent" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetSessionsFromUserSecurityQuery,
  GetSessionsFromUserSecurityQueryVariables
>;
export const RevokeSessionFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeSessionFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeCurrentUserSession" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeSessionFromUserSecurityMutation,
  RevokeSessionFromUserSecurityMutationVariables
>;
export const RevokeOtherSessionsFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeOtherSessionsFromUserSecurity" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeCurrentUserOtherSessions" },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeOtherSessionsFromUserSecurityMutation,
  RevokeOtherSessionsFromUserSecurityMutationVariables
>;
export const GetAccountsFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getAccountsFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "accounts" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "ObjectValue",
                        fields: [
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "field" },
                            value: { kind: "EnumValue", value: "CREATED_AT" },
                          },
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "direction" },
                            value: { kind: "EnumValue", value: "DESC" },
                          },
                        ],
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "accountId" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "providerId" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "scopes" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetAccountsFromUserSecurityQuery,
  GetAccountsFromUserSecurityQueryVariables
>;
export const GetSocialProvidersFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getSocialProvidersFromUserSecurity" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "socialProviders" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetSocialProvidersFromUserSecurityQuery,
  GetSocialProvidersFromUserSecurityQueryVariables
>;
export const UnlinkAccountFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "unlinkAccountFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "unlinkCurrentUserAccount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnlinkAccountFromUserSecurityMutation,
  UnlinkAccountFromUserSecurityMutationVariables
>;
export const LinkAccountFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "linkAccountFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthLinkSocialAccountInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "linkCurrentUserAccount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "url" } },
                { kind: "Field", name: { kind: "Name", value: "redirect" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  LinkAccountFromUserSecurityMutation,
  LinkAccountFromUserSecurityMutationVariables
>;
export const DeleteUserFromUserSecurityDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "deleteUserFromUserSecurity" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "AuthDeleteUserInput" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteCurrentUser" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "success" } },
                { kind: "Field", name: { kind: "Name", value: "message" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteUserFromUserSecurityMutation,
  DeleteUserFromUserSecurityMutationVariables
>;
export const CreateWorkspaceFromCreateWorkspaceRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "createWorkspaceFromCreateWorkspaceRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateWorkspaceInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createWorkspace" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceFromCreateWorkspaceRouteMutation,
  CreateWorkspaceFromCreateWorkspaceRouteMutationVariables
>;
export const CreatedWorkspaceSlugDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "CreatedWorkspaceSlug" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspace" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "slug" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreatedWorkspaceSlugQuery,
  CreatedWorkspaceSlugQueryVariables
>;
export const GetWorkspacesFromUserWorkspacesRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspacesFromUserWorkspacesRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceOrder" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationFirst" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationLast" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationAfter" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationBefore" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "workspaces" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "before" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "first" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "last" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "slug" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "updatedAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "invitations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationFirst" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationLast" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationAfter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationBefore" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "ObjectValue",
                        fields: [
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "field" },
                            value: { kind: "EnumValue", value: "CREATED_AT" },
                          },
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "direction" },
                            value: { kind: "EnumValue", value: "DESC" },
                          },
                        ],
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "workspaceId",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "roles" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "expiresAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "workspace" },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "id" },
                                        },
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "name" },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspacesFromUserWorkspacesRouteQuery,
  GetWorkspacesFromUserWorkspacesRouteQueryVariables
>;
export const AcceptWorkspaceInvitationFromUserWorkspacesRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "acceptWorkspaceInvitationFromUserWorkspacesRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "acceptWorkspaceInvitation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AcceptWorkspaceInvitationFromUserWorkspacesRouteMutation,
  AcceptWorkspaceInvitationFromUserWorkspacesRouteMutationVariables
>;
export const RejectWorkspaceInvitationFromUserWorkspacesRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "rejectWorkspaceInvitationFromUserWorkspacesRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "rejectWorkspaceInvitation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RejectWorkspaceInvitationFromUserWorkspacesRouteMutation,
  RejectWorkspaceInvitationFromUserWorkspacesRouteMutationVariables
>;
export const WorkspaceAgentSkillsListDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceAgentSkillsList" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "agentSkills" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "title" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "description" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "instructions" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "member" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceAgentSkillsListQuery,
  WorkspaceAgentSkillsListQueryVariables
>;
export const CreateWorkspaceAgentSkillDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateWorkspaceAgentSkill" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateAgentSkillInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createAgentSkill" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceAgentSkillMutation,
  CreateWorkspaceAgentSkillMutationVariables
>;
export const UpdateWorkspaceAgentSkillDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateWorkspaceAgentSkill" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateAgentSkillInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateAgentSkill" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceAgentSkillMutation,
  UpdateWorkspaceAgentSkillMutationVariables
>;
export const DeleteWorkspaceAgentSkillDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteWorkspaceAgentSkill" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteAgentSkill" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteWorkspaceAgentSkillMutation,
  DeleteWorkspaceAgentSkillMutationVariables
>;
export const WorkspaceAgentConversationsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceAgentConversations" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "agentConversations" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "title" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceAgentConversationsQuery,
  WorkspaceAgentConversationsQueryVariables
>;
export const CreateAgentConversationDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateAgentConversation" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createAgentConversation" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateAgentConversationMutation,
  CreateAgentConversationMutationVariables
>;
export const AgentConversationHistoryDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "AgentConversationHistory" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "agentConversation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "messages" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: { kind: "IntValue", value: "40" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "before" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "role" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "parts" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AgentConversationHistoryQuery,
  AgentConversationHistoryQueryVariables
>;
export const GetWorkspaceApiKeyDetailsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspaceApiKeyDetails" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceApiKeyPermissions" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
                { kind: "Field", name: { kind: "Name", value: "default" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "apiKey" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "id" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "id" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "member" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "__typename" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                          ],
                        },
                      },
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "start" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "prefix" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "revokedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "permissions" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "createdAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "updatedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "lastUsedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "expiresAt" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceApiKeyDetailsQuery,
  GetWorkspaceApiKeyDetailsQueryVariables
>;
export const GetWorkspaceApiKeyNeighborsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspaceApiKeyNeighbors" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "cursor" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "String" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceApiKeyFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceApiKeyOrder" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "previous" },
            name: { kind: "Name", value: "workspaceApiKeys" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "last" },
                value: { kind: "IntValue", value: "1" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "before" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "cursor" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "cursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "next" },
            name: { kind: "Name", value: "workspaceApiKeys" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "1" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "cursor" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "cursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceApiKeyNeighborsQuery,
  GetWorkspaceApiKeyNeighborsQueryVariables
>;
export const CreateWorkspaceApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "createWorkspaceApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateWorkspaceApiKeyInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createWorkspaceApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "apiKey" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "entity" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "start" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "prefix" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "revokedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "permissions" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "createdAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "lastUsedAt" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "expiresAt" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceApiKeyMutation,
  CreateWorkspaceApiKeyMutationVariables
>;
export const GetWorkspaceApiKeyOptionsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspaceApiKeyOptions" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeWorkspaceMembers" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
          defaultValue: { kind: "BooleanValue", value: false },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "memberFilter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberFilter" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "includeWorkspaceMembers" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "members" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "100" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "memberFilter" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceApiKeyPermissions" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
                { kind: "Field", name: { kind: "Name", value: "default" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceApiKeyOptionsQuery,
  GetWorkspaceApiKeyOptionsQueryVariables
>;
export const GetWorkspaceApiKeysDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspaceApiKeys" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceApiKeyFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceApiKeyOrder" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceApiKeys" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "before" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "before" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "first" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "last" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "last" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "member" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "__typename" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "workspaceId",
                                    },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "start" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "prefix" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "revokedAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "permissions" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "createdAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "lastUsedAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "expiresAt" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasPreviousPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "startCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceApiKeysQuery,
  GetWorkspaceApiKeysQueryVariables
>;
export const CreateWorkspaceFileDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateWorkspaceFile" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateWorkspaceFileInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createWorkspaceFile" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceFileMutation,
  CreateWorkspaceFileMutationVariables
>;
export const FileImportStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "FileImportStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "file" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "id" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "id" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "status" },
                      },
                      { kind: "Field", name: { kind: "Name", value: "url" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  FileImportStatusQuery,
  FileImportStatusQueryVariables
>;
export const WorkspaceFilesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceFiles" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "used" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Boolean" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "files" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "used" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "used" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "filename" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "url" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "mimeType" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "size" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "alt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "isUsed" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<WorkspaceFilesQuery, WorkspaceFilesQueryVariables>;
export const UpdateWorkspaceFileDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateWorkspaceFile" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateWorkspaceFileInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateWorkspaceFile" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceFileMutation,
  UpdateWorkspaceFileMutationVariables
>;
export const DeleteWorkspaceFileDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteWorkspaceFile" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteWorkspaceFile" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteWorkspaceFileMutation,
  DeleteWorkspaceFileMutationVariables
>;
export const CreateFormCustomFieldsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "CreateFormCustomFields" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "ownerType" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CustomFieldOwnerType" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "customFieldDefinitions" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "ownerType" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "ownerType" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "first" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "description" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "type" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "validations" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "readRoles" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "writeRoles" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateFormCustomFieldsQuery,
  CreateFormCustomFieldsQueryVariables
>;
export const WorkspaceIssueStatusesForSettingsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceIssueStatusesForSettings" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "issueStatuses" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "50" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "color" },
                                  },
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "description",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceIssueStatusesForSettingsQuery,
  WorkspaceIssueStatusesForSettingsQueryVariables
>;
export const CreateIssueStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateIssueStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateIssueStatusInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createIssueStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateIssueStatusMutation,
  CreateIssueStatusMutationVariables
>;
export const UpdateIssueStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateIssueStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateIssueStatusInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateIssueStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateIssueStatusMutation,
  UpdateIssueStatusMutationVariables
>;
export const MoveIssueStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "MoveIssueStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "MoveIssueStatusInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "moveIssueStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MoveIssueStatusMutation,
  MoveIssueStatusMutationVariables
>;
export const IssueCommentsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueComments" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "issueId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "showFiles" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "issueId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "comments" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "15" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "body" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdBy" },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "id" },
                                        },
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "name" },
                                        },
                                      ],
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "files" },
                                    arguments: [
                                      {
                                        kind: "Argument",
                                        name: { kind: "Name", value: "first" },
                                        value: {
                                          kind: "IntValue",
                                          value: "20",
                                        },
                                      },
                                    ],
                                    directives: [
                                      {
                                        kind: "Directive",
                                        name: {
                                          kind: "Name",
                                          value: "include",
                                        },
                                        arguments: [
                                          {
                                            kind: "Argument",
                                            name: { kind: "Name", value: "if" },
                                            value: {
                                              kind: "Variable",
                                              name: {
                                                kind: "Name",
                                                value: "showFiles",
                                              },
                                            },
                                          },
                                        ],
                                      },
                                    ],
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "edges",
                                          },
                                          selectionSet: {
                                            kind: "SelectionSet",
                                            selections: [
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "node",
                                                },
                                                selectionSet: {
                                                  kind: "SelectionSet",
                                                  selections: [
                                                    {
                                                      kind: "Field",
                                                      name: {
                                                        kind: "Name",
                                                        value: "id",
                                                      },
                                                    },
                                                    {
                                                      kind: "Field",
                                                      name: {
                                                        kind: "Name",
                                                        value: "filename",
                                                      },
                                                    },
                                                    {
                                                      kind: "Field",
                                                      name: {
                                                        kind: "Name",
                                                        value: "url",
                                                      },
                                                    },
                                                  ],
                                                },
                                              },
                                            ],
                                          },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<IssueCommentsQuery, IssueCommentsQueryVariables>;
export const PostIssueCommentDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "PostIssueComment" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateCommentInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createComment" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PostIssueCommentMutation,
  PostIssueCommentMutationVariables
>;
export const EditIssueCommentDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "EditIssueComment" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateCommentInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateComment" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  EditIssueCommentMutation,
  EditIssueCommentMutationVariables
>;
export const RemoveIssueCommentDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "RemoveIssueComment" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteComment" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RemoveIssueCommentMutation,
  RemoveIssueCommentMutationVariables
>;
export const IssueAttachmentsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueAttachments" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "issueId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "issueId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "files" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "filename" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "url" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueAttachmentsQuery,
  IssueAttachmentsQueryVariables
>;
export const AssignedIssueLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "AssignedIssueLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "issueId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "issueId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "labels" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "100" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "color" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AssignedIssueLabelsQuery,
  AssignedIssueLabelsQueryVariables
>;
export const IssueLabelChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueLabelChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "labels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "color" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueLabelChoicesQuery,
  IssueLabelChoicesQueryVariables
>;
export const AssignIssueLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "AssignIssueLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetIssueLabelsInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setIssueLabels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "color" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AssignIssueLabelsMutation,
  AssignIssueLabelsMutationVariables
>;
export const IssueRelationTargetChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueRelationTargetChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issues" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "number" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "title" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueRelationTargetChoicesQuery,
  IssueRelationTargetChoicesQueryVariables
>;
export const CreateIssueRelationDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateIssueRelation" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateIssueRelationInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createIssueRelation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateIssueRelationMutation,
  CreateIssueRelationMutationVariables
>;
export const UpdateIssueRelationDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateIssueRelation" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateIssueRelationInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateIssueRelation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateIssueRelationMutation,
  UpdateIssueRelationMutationVariables
>;
export const IssueRelationsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueRelations" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "issueId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "inverseAfter" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "issueId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "relations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "relatedIssue",
                                    },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "id" },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "number",
                                          },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "title",
                                          },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "status",
                                          },
                                          selectionSet: {
                                            kind: "SelectionSet",
                                            selections: [
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "id",
                                                },
                                              },
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "name",
                                                },
                                              },
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "type",
                                                },
                                              },
                                            ],
                                          },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "inverseRelations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "inverseAfter" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "issue" },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "id" },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "number",
                                          },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "title",
                                          },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "status",
                                          },
                                          selectionSet: {
                                            kind: "SelectionSet",
                                            selections: [
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "id",
                                                },
                                              },
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "name",
                                                },
                                              },
                                              {
                                                kind: "Field",
                                                name: {
                                                  kind: "Name",
                                                  value: "type",
                                                },
                                              },
                                            ],
                                          },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<IssueRelationsQuery, IssueRelationsQueryVariables>;
export const DeleteIssueRelationDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteIssueRelation" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteIssueRelation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteIssueRelationMutation,
  DeleteIssueRelationMutationVariables
>;
export const IssueSubIssuesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueSubIssues" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "issueId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "issueId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  alias: { kind: "Name", value: "summaryChildren" },
                  name: { kind: "Name", value: "children" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "100" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "status" },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "type" },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "children" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "20" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "number" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "title" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "status" },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "id" },
                                        },
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "name" },
                                        },
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "type" },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<IssueSubIssuesQuery, IssueSubIssuesQueryVariables>;
export const UnlinkSubIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UnlinkSubIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateIssueInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnlinkSubIssueMutation,
  UnlinkSubIssueMutationVariables
>;
export const MoveSubIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "MoveSubIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "MoveIssueInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "moveSubIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MoveSubIssueMutation,
  MoveSubIssueMutationVariables
>;
export const SubIssueWorkspaceIssueStatusesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "SubIssueWorkspaceIssueStatuses" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "issueStatuses" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "100" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SubIssueWorkspaceIssueStatusesQuery,
  SubIssueWorkspaceIssueStatusesQueryVariables
>;
export const CreateSubIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateSubIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateIssueInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateSubIssueMutation,
  CreateSubIssueMutationVariables
>;
export const IssueDetailsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueDetails" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "duplicateFilter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "IssueRelationFilter" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "title" } },
                { kind: "Field", name: { kind: "Name", value: "number" } },
                { kind: "Field", name: { kind: "Name", value: "description" } },
                { kind: "Field", name: { kind: "Name", value: "archivedAt" } },
                { kind: "Field", name: { kind: "Name", value: "trashedAt" } },
                { kind: "Field", name: { kind: "Name", value: "dueDate" } },
                { kind: "Field", name: { kind: "Name", value: "estimate" } },
                { kind: "Field", name: { kind: "Name", value: "startedAt" } },
                { kind: "Field", name: { kind: "Name", value: "completedAt" } },
                { kind: "Field", name: { kind: "Name", value: "canceledAt" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "parent" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "number" },
                      },
                      { kind: "Field", name: { kind: "Name", value: "title" } },
                    ],
                  },
                },
                {
                  kind: "Field",
                  alias: { kind: "Name", value: "duplicateRelations" },
                  name: { kind: "Name", value: "relations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "1" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "duplicateFilter" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "relatedIssue",
                                    },
                                    selectionSet: {
                                      kind: "SelectionSet",
                                      selections: [
                                        {
                                          kind: "Field",
                                          name: { kind: "Name", value: "id" },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "number",
                                          },
                                        },
                                        {
                                          kind: "Field",
                                          name: {
                                            kind: "Name",
                                            value: "title",
                                          },
                                        },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "assignee" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "status" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "type" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<IssueDetailsQuery, IssueDetailsQueryVariables>;
export const IssueAssigneeChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueAssigneeChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberFilter" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "members" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "30" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueAssigneeChoicesQuery,
  IssueAssigneeChoicesQueryVariables
>;
export const IssueFilterMembersDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueFilterMembers" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberFilter" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "members" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "30" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueFilterMembersQuery,
  IssueFilterMembersQueryVariables
>;
export const IssueFilterProjectsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueFilterProjects" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "projects" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "30" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueFilterProjectsQuery,
  IssueFilterProjectsQueryVariables
>;
export const IssueFilterLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueFilterLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "labels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "30" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueFilterLabelsQuery,
  IssueFilterLabelsQueryVariables
>;
export const IssueParentChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueParentChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issues" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "30" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "number" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "title" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueParentChoicesQuery,
  IssueParentChoicesQueryVariables
>;
export const IssueWorkspaceIssueStatusesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueWorkspaceIssueStatuses" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "issueStatuses" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "100" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueWorkspaceIssueStatusesQuery,
  IssueWorkspaceIssueStatusesQueryVariables
>;
export const WorkspaceIssueListDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceIssueList" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "IssueOrder" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeArchived" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeTrashed" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "IssueFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issues" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeArchived" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeArchived" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeTrashed" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeTrashed" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "30" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "orderBy" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "orderBy" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "number" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "title" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "description" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "dueDate" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "estimate" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startedAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "completedAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "canceledAt" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "assignee" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "status" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "priority" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "parent" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "number" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "title" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "project" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceIssueListQuery,
  WorkspaceIssueListQueryVariables
>;
export const WorkspaceIssueCountDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceIssueCount" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeArchived" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeTrashed" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "IssueFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "issuesCount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeArchived" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeArchived" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeTrashed" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeTrashed" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "count" } },
                { kind: "Field", name: { kind: "Name", value: "precision" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceIssueCountQuery,
  WorkspaceIssueCountQueryVariables
>;
export const CreateIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateIssueInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<CreateIssueMutation, CreateIssueMutationVariables>;
export const UpdateIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateIssueInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<UpdateIssueMutation, UpdateIssueMutationVariables>;
export const ArchiveIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "ArchiveIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "archiveIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ArchiveIssueMutation,
  ArchiveIssueMutationVariables
>;
export const MoveIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "MoveIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "MoveIssueInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "moveIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MoveIssueMutation, MoveIssueMutationVariables>;
export const UnarchiveIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UnarchiveIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "unarchiveIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnarchiveIssueMutation,
  UnarchiveIssueMutationVariables
>;
export const DeleteIssueDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteIssue" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteIssue" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<DeleteIssueMutation, DeleteIssueMutationVariables>;
export const IssueProjectChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "IssueProjectChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "projects" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "30" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  IssueProjectChoicesQuery,
  IssueProjectChoicesQueryVariables
>;
export const WorkspaceLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "labels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "color" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "description" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceLabelsQuery,
  WorkspaceLabelsQueryVariables
>;
export const CreateWorkspaceLabelDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateWorkspaceLabel" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateLabelInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createLabel" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceLabelMutation,
  CreateWorkspaceLabelMutationVariables
>;
export const UpdateWorkspaceLabelDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateWorkspaceLabel" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateLabelInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateLabel" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceLabelMutation,
  UpdateWorkspaceLabelMutationVariables
>;
export const DeleteWorkspaceLabelDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteWorkspaceLabel" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteLabel" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteWorkspaceLabelMutation,
  DeleteWorkspaceLabelMutationVariables
>;
export const GetCurrentWorkspaceFromWorkspaceLayoutDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getCurrentWorkspaceFromWorkspaceLayout" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "workspaceSlug" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "String" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspace" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "slug" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "workspaceSlug" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "slug" } },
                { kind: "Field", name: { kind: "Name", value: "language" } },
                { kind: "Field", name: { kind: "Name", value: "timezone" } },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentWorkspaceMember" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "workspaceId" } },
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "roles" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "type" } },
                { kind: "Field", name: { kind: "Name", value: "status" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "email" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "currentAbilityRules" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "actions" } },
                { kind: "Field", name: { kind: "Name", value: "subjects" } },
                { kind: "Field", name: { kind: "Name", value: "fields" } },
                { kind: "Field", name: { kind: "Name", value: "conditions" } },
                { kind: "Field", name: { kind: "Name", value: "inverted" } },
                { kind: "Field", name: { kind: "Name", value: "reason" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetCurrentWorkspaceFromWorkspaceLayoutQuery,
  GetCurrentWorkspaceFromWorkspaceLayoutQueryVariables
>;
export const SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "setWorkspaceMemberPermissionsFromWorkspaceMemberRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: {
                kind: "Name",
                value: "SetWorkspaceMemberPermissionsInput",
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setWorkspaceMemberPermissions" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutation,
  SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutationVariables
>;
export const UpdateWorkspaceMemberFromWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "updateWorkspaceMemberFromWorkspaceMemberRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateWorkspaceMemberInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateWorkspaceMember" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceMemberFromWorkspaceMemberRouteMutation,
  UpdateWorkspaceMemberFromWorkspaceMemberRouteMutationVariables
>;
export const SetWorkspaceMemberRolesFromWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "setWorkspaceMemberRolesFromWorkspaceMemberRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetWorkspaceMemberRolesInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setWorkspaceMemberRoles" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutation,
  SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutationVariables
>;
export const GetWorkspaceMemberNeighborsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspaceMemberNeighbors" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "cursor" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "String" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberOrder" },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  alias: { kind: "Name", value: "previous" },
                  name: { kind: "Name", value: "members" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: { kind: "IntValue", value: "1" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "cursor" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "cursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  alias: { kind: "Name", value: "next" },
                  name: { kind: "Name", value: "members" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "1" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "cursor" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "cursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceMemberNeighborsQuery,
  GetWorkspaceMemberNeighborsQueryVariables
>;
export const GetWorkspaceMemberFromWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: {
        kind: "Name",
        value: "getWorkspaceMemberFromWorkspaceMemberRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceMember" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "workspaceId" } },
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "roles" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "type" } },
                { kind: "Field", name: { kind: "Name", value: "status" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "email" } },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceRoles" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "role" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "workspacePermissions" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceMemberFromWorkspaceMemberRouteQuery,
  GetWorkspaceMemberFromWorkspaceMemberRouteQueryVariables
>;
export const RemoveWorkspaceMemberFromWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "removeWorkspaceMemberFromWorkspaceMemberRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "removeWorkspaceMember" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RemoveWorkspaceMemberFromWorkspaceMemberRouteMutation,
  RemoveWorkspaceMemberFromWorkspaceMemberRouteMutationVariables
>;
export const UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "updateWorkspaceMemberStatusFromWorkspaceMembersRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateWorkspaceMemberInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateWorkspaceMember" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutation,
  UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutationVariables
>;
export const GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteDocument =
  {
    kind: "Document",
    definitions: [
      {
        kind: "OperationDefinition",
        operation: "query",
        name: {
          kind: "Name",
          value:
            "getWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRoute",
        },
        selectionSet: {
          kind: "SelectionSet",
          selections: [
            {
              kind: "Field",
              name: { kind: "Name", value: "workspaceRoles" },
              selectionSet: {
                kind: "SelectionSet",
                selections: [
                  { kind: "Field", name: { kind: "Name", value: "role" } },
                  { kind: "Field", name: { kind: "Name", value: "grantable" } },
                ],
              },
            },
            {
              kind: "Field",
              name: { kind: "Name", value: "workspacePermissions" },
              selectionSet: {
                kind: "SelectionSet",
                selections: [
                  {
                    kind: "Field",
                    name: { kind: "Name", value: "permission" },
                  },
                  { kind: "Field", name: { kind: "Name", value: "grantable" } },
                ],
              },
            },
          ],
        },
      },
    ],
  } as unknown as DocumentNode<
    GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQuery,
    GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQueryVariables
  >;
export const GetRolesFromInviteWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getRolesFromInviteWorkspaceMemberRoute" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceRoles" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "role" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetRolesFromInviteWorkspaceMemberRouteQuery,
  GetRolesFromInviteWorkspaceMemberRouteQueryVariables
>;
export const CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "createWorkspaceInvitationFromInviteWorkspaceMemberRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateWorkspaceInvitationInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createWorkspaceInvitation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutation,
  CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutationVariables
>;
export const GetWorkspaceMembersFromWorkspaceMembersRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: {
        kind: "Name",
        value: "getWorkspaceMembersFromWorkspaceMembersRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "before" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "first" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "last" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "orderBy" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceMemberOrder" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationFirst" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationLast" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationAfter" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationBefore" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "invitationFilter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "WorkspaceInvitationFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeWorkspaceInvitations" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
          defaultValue: { kind: "BooleanValue", value: false },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "members" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "before" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "first" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "last" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "orderBy" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "filter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "query" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "query" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "workspaceId",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "roles" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "status" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "createdAt" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "email" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "invitations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationFirst" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "last" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationLast" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationAfter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "before" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationBefore" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "filter" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "invitationFilter" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "orderBy" },
                      value: {
                        kind: "ObjectValue",
                        fields: [
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "field" },
                            value: { kind: "EnumValue", value: "CREATED_AT" },
                          },
                          {
                            kind: "ObjectField",
                            name: { kind: "Name", value: "direction" },
                            value: { kind: "EnumValue", value: "DESC" },
                          },
                        ],
                      },
                    },
                  ],
                  directives: [
                    {
                      kind: "Directive",
                      name: { kind: "Name", value: "include" },
                      arguments: [
                        {
                          kind: "Argument",
                          name: { kind: "Name", value: "if" },
                          value: {
                            kind: "Variable",
                            name: {
                              kind: "Name",
                              value: "includeWorkspaceInvitations",
                            },
                          },
                        },
                      ],
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "workspaceId",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "email" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "roles" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "status" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "expiresAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startCursor" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasPreviousPage" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceMembersFromWorkspaceMembersRouteQuery,
  GetWorkspaceMembersFromWorkspaceMembersRouteQueryVariables
>;
export const CancelWorkspaceInvitationFromWorkspaceMembersRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "cancelWorkspaceInvitationFromWorkspaceMembersRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "cancelWorkspaceInvitation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CancelWorkspaceInvitationFromWorkspaceMembersRouteMutation,
  CancelWorkspaceInvitationFromWorkspaceMembersRouteMutationVariables
>;
export const WorkspaceProjectLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceProjectLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            alias: { kind: "Name", value: "labels" },
            name: { kind: "Name", value: "projectLabels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "color" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "description" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceProjectLabelsQuery,
  WorkspaceProjectLabelsQueryVariables
>;
export const CreateWorkspaceProjectLabelDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateWorkspaceProjectLabel" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateProjectLabelInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createProjectLabel" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateWorkspaceProjectLabelMutation,
  CreateWorkspaceProjectLabelMutationVariables
>;
export const UpdateWorkspaceProjectLabelDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateWorkspaceProjectLabel" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateProjectLabelInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateProjectLabel" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceProjectLabelMutation,
  UpdateWorkspaceProjectLabelMutationVariables
>;
export const DeleteWorkspaceProjectLabelDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteWorkspaceProjectLabel" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteProjectLabel" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteWorkspaceProjectLabelMutation,
  DeleteWorkspaceProjectLabelMutationVariables
>;
export const WorkspaceProjectStatusesForSettingsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceProjectStatusesForSettings" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "projectStatuses" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "50" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "includeArchived" },
                      value: { kind: "BooleanValue", value: true },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "color" },
                                  },
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "description",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "indefinite" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "archivedAt" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceProjectStatusesForSettingsQuery,
  WorkspaceProjectStatusesForSettingsQueryVariables
>;
export const CreateProjectStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateProjectStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateProjectStatusInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createProjectStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateProjectStatusMutation,
  CreateProjectStatusMutationVariables
>;
export const UpdateProjectStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateProjectStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateProjectStatusInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateProjectStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateProjectStatusMutation,
  UpdateProjectStatusMutationVariables
>;
export const MoveProjectStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "MoveProjectStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "MoveProjectStatusInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "moveProjectStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MoveProjectStatusMutation,
  MoveProjectStatusMutationVariables
>;
export const ArchiveProjectStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "ArchiveProjectStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "archiveProjectStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ArchiveProjectStatusMutation,
  ArchiveProjectStatusMutationVariables
>;
export const RestoreProjectStatusDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "RestoreProjectStatus" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "unarchiveProjectStatus" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RestoreProjectStatusMutation,
  RestoreProjectStatusMutationVariables
>;
export const WorkspaceProjectDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceProject" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "projectId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "project" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "projectId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "description" } },
                { kind: "Field", name: { kind: "Name", value: "startDate" } },
                { kind: "Field", name: { kind: "Name", value: "targetDate" } },
                { kind: "Field", name: { kind: "Name", value: "priority" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "status" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "color" } },
                      { kind: "Field", name: { kind: "Name", value: "type" } },
                    ],
                  },
                },
                { kind: "Field", name: { kind: "Name", value: "archivedAt" } },
                { kind: "Field", name: { kind: "Name", value: "trashedAt" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "issues" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "30" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "after" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "after" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "number" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "title" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "pageInfo" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "hasNextPage" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endCursor" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceProjectQuery,
  WorkspaceProjectQueryVariables
>;
export const CreateProjectDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "CreateProject" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateProjectInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createProject" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateProjectMutation,
  CreateProjectMutationVariables
>;
export const UpdateProjectDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UpdateProject" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateProjectInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateProject" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateProjectMutation,
  UpdateProjectMutationVariables
>;
export const AssignedProjectLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "AssignedProjectLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "projectId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "project" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "projectId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "labels" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "100" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "color" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AssignedProjectLabelsQuery,
  AssignedProjectLabelsQueryVariables
>;
export const ProjectLabelChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "ProjectLabelChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            alias: { kind: "Name", value: "labels" },
            name: { kind: "Name", value: "projectLabels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "20" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "color" },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ProjectLabelChoicesQuery,
  ProjectLabelChoicesQueryVariables
>;
export const AssignProjectLabelsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "AssignProjectLabels" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "SetProjectLabelsInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "setProjectLabels" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "color" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AssignProjectLabelsMutation,
  AssignProjectLabelsMutationVariables
>;
export const WorkspaceProjectStatusOptionsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceProjectStatusOptions" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeArchived" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "selectedWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "projectStatuses" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "50" },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "includeArchived" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "includeArchived" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceProjectStatusOptionsQuery,
  WorkspaceProjectStatusOptionsQueryVariables
>;
export const WorkspaceProjectsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceProjects" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeTrashed" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeArchived" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "ProjectFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "projects" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "30" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeTrashed" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeTrashed" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeArchived" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeArchived" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "description" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "status" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "name" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "color" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "type" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceProjectsQuery,
  WorkspaceProjectsQueryVariables
>;
export const WorkspaceProjectCountDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "WorkspaceProjectCount" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeTrashed" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "includeArchived" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "filter" },
          },
          type: {
            kind: "NamedType",
            name: { kind: "Name", value: "ProjectFilter" },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "query" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "projectsCount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeTrashed" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeTrashed" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "includeArchived" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "includeArchived" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "filter" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "query" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "query" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "count" } },
                { kind: "Field", name: { kind: "Name", value: "precision" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  WorkspaceProjectCountQuery,
  WorkspaceProjectCountQueryVariables
>;
export const ArchiveProjectDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "ArchiveProject" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "archiveProject" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ArchiveProjectMutation,
  ArchiveProjectMutationVariables
>;
export const DeleteProjectDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "DeleteProject" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteProject" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteProjectMutation,
  DeleteProjectMutationVariables
>;
export const UnarchiveProjectDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "UnarchiveProject" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "unarchiveProject" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UnarchiveProjectMutation,
  UnarchiveProjectMutationVariables
>;
export const UpdateWorkspaceFromSettingsRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateWorkspaceFromSettingsRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateWorkspaceInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateWorkspace" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceFromSettingsRouteMutation,
  UpdateWorkspaceFromSettingsRouteMutationVariables
>;
export const DeleteWorkspaceFromSettingsRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "deleteWorkspaceFromSettingsRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteWorkspace" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteWorkspaceFromSettingsRouteMutation,
  DeleteWorkspaceFromSettingsRouteMutationVariables
>;
export const LeaveWorkspaceFromSettingsRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "leaveWorkspaceFromSettingsRoute" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "leaveWorkspace" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "memberId" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  LeaveWorkspaceFromSettingsRouteMutation,
  LeaveWorkspaceFromSettingsRouteMutationVariables
>;
export const GetFirstWorkspaceFromWorkspacesRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getFirstWorkspaceFromWorkspacesRoute" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "workspaces" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "first" },
                      value: { kind: "IntValue", value: "1" },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "edges" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "node" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "slug" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetFirstWorkspaceFromWorkspacesRouteQuery,
  GetFirstWorkspaceFromWorkspacesRouteQueryVariables
>;
export const SignInFromLoginFormDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "signInFromLoginForm" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthSignInInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "signIn" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "user" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SignInFromLoginFormMutation,
  SignInFromLoginFormMutationVariables
>;
export const SignUpFromLoginFormDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "signUpFromLoginForm" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthSignUpInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "signUp" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SignUpFromLoginFormMutation,
  SignUpFromLoginFormMutationVariables
>;
export const GetSocialProvidersFromLoginFormDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getSocialProvidersFromLoginForm" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "socialProviders" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetSocialProvidersFromLoginFormQuery,
  GetSocialProvidersFromLoginFormQueryVariables
>;
export const SignInSocialFromLoginFormDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "signInSocialFromLoginForm" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthSignInSocialInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "signInSocial" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "redirect" } },
                { kind: "Field", name: { kind: "Name", value: "url" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SignInSocialFromLoginFormMutation,
  SignInSocialFromLoginFormMutationVariables
>;
export const RequestPasswordResetFromForgotPasswordDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "requestPasswordResetFromForgotPassword" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthRequestPasswordResetInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "requestPasswordReset" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "status" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RequestPasswordResetFromForgotPasswordMutation,
  RequestPasswordResetFromForgotPasswordMutationVariables
>;
export const GetCurrentUserFromAuthLayoutDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getCurrentUserFromAuthLayout" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetCurrentUserFromAuthLayoutQuery,
  GetCurrentUserFromAuthLayoutQueryVariables
>;
export const ResetPasswordFromResetPasswordDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "resetPasswordFromResetPassword" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthResetPasswordInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "resetPassword" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ResetPasswordFromResetPasswordMutation,
  ResetPasswordFromResetPasswordMutationVariables
>;
export const SendVerificationEmailFromVerifyEmailDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "sendVerificationEmailFromVerifyEmail" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AuthSendVerificationEmailInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "sendVerificationEmail" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SendVerificationEmailFromVerifyEmailMutation,
  SendVerificationEmailFromVerifyEmailMutationVariables
>;
export const GetCurrentUserFromInviteRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getCurrentUserFromInviteRoute" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "currentUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "email" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetCurrentUserFromInviteRouteQuery,
  GetCurrentUserFromInviteRouteQueryVariables
>;
export const GetWorkspaceInvitationFromInviteRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getWorkspaceInvitationFromInviteRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "workspaceInvitation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "workspaceId" } },
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "email" } },
                { kind: "Field", name: { kind: "Name", value: "roles" } },
                { kind: "Field", name: { kind: "Name", value: "status" } },
                { kind: "Field", name: { kind: "Name", value: "expiresAt" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "workspace" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "slug" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetWorkspaceInvitationFromInviteRouteQuery,
  GetWorkspaceInvitationFromInviteRouteQueryVariables
>;
export const AcceptWorkspaceInvitationFromInviteRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "acceptWorkspaceInvitationFromInviteRoute" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "acceptWorkspaceInvitation" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "memberId" } },
                { kind: "Field", name: { kind: "Name", value: "workspaceId" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AcceptWorkspaceInvitationFromInviteRouteMutation,
  AcceptWorkspaceInvitationFromInviteRouteMutationVariables
>;
export const AddWorkspaceServiceAccountFromWorkspaceMembersRouteDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: {
        kind: "Name",
        value: "addWorkspaceServiceAccountFromWorkspaceMembersRoute",
      },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "AddWorkspaceMemberInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "addWorkspaceMember" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutation,
  AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutationVariables
>;
export const RevokeUserApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeUserApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeUserApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "revokedAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeUserApiKeyMutation,
  RevokeUserApiKeyMutationVariables
>;
export const RevokeWorkspaceApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeWorkspaceApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeWorkspaceApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "revokedAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeWorkspaceApiKeyMutation,
  RevokeWorkspaceApiKeyMutationVariables
>;
export const UpdateUserApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateUserApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateUserApiKeyInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateUserApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "start" } },
                { kind: "Field", name: { kind: "Name", value: "prefix" } },
                { kind: "Field", name: { kind: "Name", value: "revokedAt" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "lastUsedAt" } },
                { kind: "Field", name: { kind: "Name", value: "expiresAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateUserApiKeyMutation,
  UpdateUserApiKeyMutationVariables
>;
export const UpdateWorkspaceApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateWorkspaceApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateWorkspaceApiKeyInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateWorkspaceApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "start" } },
                { kind: "Field", name: { kind: "Name", value: "prefix" } },
                { kind: "Field", name: { kind: "Name", value: "revokedAt" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "lastUsedAt" } },
                { kind: "Field", name: { kind: "Name", value: "expiresAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateWorkspaceApiKeyMutation,
  UpdateWorkspaceApiKeyMutationVariables
>;
export const SystemAccountPermissionChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "systemAccountPermissionChoices" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemAccountPermissions" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
                { kind: "Field", name: { kind: "Name", value: "default" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SystemAccountPermissionChoicesQuery,
  SystemAccountPermissionChoicesQueryVariables
>;
export const ManagedSystemAccountDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "managedSystemAccount" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemAccount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                { kind: "Field", name: { kind: "Name", value: "enabled" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "createdById" } },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  ManagedSystemAccountQuery,
  ManagedSystemAccountQueryVariables
>;
export const CreateManagedSystemAccountDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "createManagedSystemAccount" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateSystemAccountInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createSystemAccount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateManagedSystemAccountMutation,
  CreateManagedSystemAccountMutationVariables
>;
export const UpdateManagedSystemAccountDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateManagedSystemAccount" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateSystemAccountInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateSystemAccount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateManagedSystemAccountMutation,
  UpdateManagedSystemAccountMutationVariables
>;
export const DeleteManagedSystemAccountDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "deleteManagedSystemAccount" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "deleteSystemAccount" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteManagedSystemAccountMutation,
  DeleteManagedSystemAccountMutationVariables
>;
export const CreateSystemApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "createSystemApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "CreateSystemApiKeyInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createSystemApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "apiKey" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "entity" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateSystemApiKeyMutation,
  CreateSystemApiKeyMutationVariables
>;
export const SystemApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "systemApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "systemAccount" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "__typename" },
                      },
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                    ],
                  },
                },
                { kind: "Field", name: { kind: "Name", value: "revokedAt" } },
                { kind: "Field", name: { kind: "Name", value: "permissions" } },
                { kind: "Field", name: { kind: "Name", value: "prefix" } },
                { kind: "Field", name: { kind: "Name", value: "start" } },
                { kind: "Field", name: { kind: "Name", value: "createdAt" } },
                { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
                { kind: "Field", name: { kind: "Name", value: "lastUsedAt" } },
                { kind: "Field", name: { kind: "Name", value: "expiresAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<SystemApiKeyQuery, SystemApiKeyQueryVariables>;
export const UpdateSystemApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "updateSystemApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "UpdateSystemApiKeyInput" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "updateSystemApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateSystemApiKeyMutation,
  UpdateSystemApiKeyMutationVariables
>;
export const SystemKeyPermissionChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "systemKeyPermissionChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "systemAccountId" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
        },
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "apiKeyId" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemApiKeyPermissions" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "systemAccountId" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "systemAccountId" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "apiKeyId" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "apiKeyId" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "permission" } },
                { kind: "Field", name: { kind: "Name", value: "grantable" } },
                { kind: "Field", name: { kind: "Name", value: "default" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SystemKeyPermissionChoicesQuery,
  SystemKeyPermissionChoicesQueryVariables
>;
export const SystemKeyAccountChoicesDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "systemKeyAccountChoices" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "after" },
          },
          type: { kind: "NamedType", name: { kind: "Name", value: "String" } },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "systemAccounts" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "first" },
                value: { kind: "IntValue", value: "100" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "after" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "after" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "filter" },
                value: {
                  kind: "ObjectValue",
                  fields: [
                    {
                      kind: "ObjectField",
                      name: { kind: "Name", value: "enabled" },
                      value: { kind: "BooleanValue", value: true },
                    },
                  ],
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                            },
                            {
                              kind: "Field",
                              name: {
                                kind: "Name",
                                value: "apiKeyPermissions",
                              },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "permission" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "grantable" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "default" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "endCursor" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SystemKeyAccountChoicesQuery,
  SystemKeyAccountChoicesQueryVariables
>;
export const RevokeSystemApiKeyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "revokeSystemApiKey" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "ID" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "revokeSystemApiKey" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "revokedAt" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RevokeSystemApiKeyMutation,
  RevokeSystemApiKeyMutationVariables
>;
export const GetPasswordPolicyDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "getPasswordPolicy" },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "passwordPolicy" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "minLength" } },
                { kind: "Field", name: { kind: "Name", value: "maxLength" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  GetPasswordPolicyQuery,
  GetPasswordPolicyQueryVariables
>;
export const RequestTemporaryUploadDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "mutation",
      name: { kind: "Name", value: "RequestTemporaryUpload" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "input" },
          },
          type: {
            kind: "NonNullType",
            type: {
              kind: "ListType",
              type: {
                kind: "NonNullType",
                type: {
                  kind: "NamedType",
                  name: { kind: "Name", value: "TemporaryFileUploadInput" },
                },
              },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "createTemporaryFileUploads" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "input" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "input" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "url" } },
                { kind: "Field", name: { kind: "Name", value: "resourceUrl" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "fields" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "name" } },
                      { kind: "Field", name: { kind: "Name", value: "value" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  RequestTemporaryUploadMutation,
  RequestTemporaryUploadMutationVariables
>;
