/* eslint-disable */
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
import { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
/** Identity type, contact details, and initial roles or permissions for directly adding a user or service account to the selected workspace. */
export type AddWorkspaceMemberInput = {
  /** Email address of an existing platform `User` account (required when `type` is `USER`). */
  email?: string | null | undefined;
  /** Display name for the workspace member (required when `type` is `SERVICE_ACCOUNT`; defaults to the user's name for `USER`). */
  name?: string | null | undefined;
  /** Additional explicit workspace permissions to grant directly to the member. */
  permissions?: Array<WorkspacePermission> | null | undefined;
  /** Initial workspace roles to assign. Defaults to the configured default workspace role when omitted; service accounts may pass an empty list. */
  roles?: Array<WorkspaceRole> | null | undefined;
  /** Member principal type (`USER` or `SERVICE_ACCOUNT`). Defaults to `USER` when omitted. */
  type?: WorkspaceMemberType | null | undefined;
};

/** The new email address and optional verification redirect URL for changing the current user's email. */
export type AuthChangeEmailInput = {
  /** Optional client URL to redirect to after email-change verification succeeds. */
  callbackURL?: string | null | undefined;
  /** Replacement email address for the current user account. */
  newEmail: string;
};

/** Current and replacement credentials for changing the signed-in user's password. */
export type AuthChangePasswordInput = {
  /** Current password verifying the signed-in user. */
  currentPassword: string;
  /** New password meeting the active `passwordPolicy` length requirements. */
  newPassword: string;
  /** When true, revokes all other active sessions belonging to the current user. */
  revokeOtherSessions?: boolean | null | undefined;
};

/** Optional verification credentials and callback URL for deleting the current user account. */
export type AuthDeleteUserInput = {
  /** Optional client URL to redirect to after email deletion verification completes. */
  callbackURL?: string | null | undefined;
  /** Current account password when re-authentication is required to confirm deletion. */
  password?: string | null | undefined;
  /** One-time verification token confirming a pending account deletion request. */
  token?: string | null | undefined;
};

/** Provider identifier, callback URLs, and optional OAuth parameters for linking a social or OpenID Connect account to the current user. */
export type AuthLinkSocialAccountInput = {
  /** Optional client URL to redirect to after the provider callback succeeds. */
  callbackURL?: string | null | undefined;
  /** Optional client URL to redirect to if the provider callback fails. */
  errorCallbackURL?: string | null | undefined;
  /** Optional `login_hint` (such as an email address) forwarded to the identity provider. */
  loginHint?: string | null | undefined;
  /** Identifier of the configured social or OpenID Connect provider (from `socialProviders`). */
  provider: string;
  /** Additional OAuth scopes to request from the provider. */
  scopes?: Array<string> | null | undefined;
};

/** Email address and optional redirect destination for requesting a password reset link. */
export type AuthRequestPasswordResetInput = {
  /** Email address of the account requesting a password reset. */
  email: string;
  /** Optional client URL to which the password-reset link should direct the user. */
  redirectTo?: string | null | undefined;
};

/** One-time reset token and replacement password for completing a password reset. */
export type AuthResetPasswordInput = {
  /** New password meeting the active `passwordPolicy` length requirements. */
  newPassword: string;
  /** One-time token delivered by the password-reset email. */
  token: string;
};

/** Target email address and optional callback URL for sending an email verification message. */
export type AuthSendVerificationEmailInput = {
  /** Optional client URL to redirect to after the verification link is clicked. */
  callbackURL?: string | null | undefined;
  /** Email address of the user account to verify. */
  email: string;
};

/** Email address, password, and session persistence options for credential sign-in. */
export type AuthSignInInput = {
  /** Optional client URL returned in the sign-in result or email verification flow. */
  callbackURL?: string | null | undefined;
  /** Email address of the user account. */
  email: string;
  /** Plaintext password for credential authentication. */
  password: string;
  /** Whether the session cookie should persist across browser restarts (`true` by default). */
  rememberMe?: boolean | null | undefined;
};

/** Provider identifier, callback URLs, and optional OAuth parameters for starting a social or OpenID Connect sign-in flow. */
export type AuthSignInSocialInput = {
  /** Optional client URL to redirect to after existing-user authentication succeeds. */
  callbackURL?: string | null | undefined;
  /** Optional client URL to redirect to if the provider callback fails. */
  errorCallbackURL?: string | null | undefined;
  /** Optional `login_hint` (such as an email address) forwarded to the identity provider. */
  loginHint?: string | null | undefined;
  /** Optional client URL to redirect to when the provider callback creates a brand-new user account. */
  newUserCallbackURL?: string | null | undefined;
  /** Identifier of the configured social or OpenID Connect provider (from `socialProviders`). */
  provider: string;
  /** Whether this social sign-in flow is permitted to provision a new user account if none exists yet. */
  requestSignUp?: boolean | null | undefined;
  /** Additional OAuth scopes to request from the provider. */
  scopes?: Array<string> | null | undefined;
};

/** Profile details, credentials, and session options for registering a new user account. */
export type AuthSignUpInput = {
  /** Optional client URL to redirect to after email verification completes. */
  callbackURL?: string | null | undefined;
  /** Unique primary email address for the new user account. */
  email: string;
  /** Optional avatar image URL for the new user profile. */
  image?: string | null | undefined;
  /** Display name for the new user account. */
  name: string;
  /** Initial password meeting the active `passwordPolicy` length requirements. */
  password: string;
  /** Whether an automatically created session cookie should persist across browser restarts. */
  rememberMe?: boolean | null | undefined;
};

/** Profile fields to update on the current authenticated user. Omit a field to keep its current value. */
export type AuthUpdateUserInput = {
  /** Replacement avatar image URL, or null to remove the avatar. */
  image?: string | null | undefined;
  /** Replacement ISO 639-1 language code for this user. */
  language?: string | null | undefined;
  /** Replacement display name for the current user. */
  name?: string | null | undefined;
  /** Replacement IANA time zone for this user. */
  timezone?: string | null | undefined;
};

/** Optional reason and expiration lifetime for banning a platform user account. */
export type BanUserInput = {
  /** Optional ban duration in positive whole seconds. Omit for a permanent ban. */
  expiresIn?: number | null | undefined;
  /** Optional administrative reason recorded for the ban. */
  reason?: string | null | undefined;
};

/** Indicates whether a returned record count is exact or a bounded lower estimate. */
export const CountPrecision = {
  /** The returned `count` is a bounded lower limit; at least this many matching records exist. */
  AT_LEAST: 'AT_LEAST',
  /** The returned `count` equals the exact total number of matching records. */
  EXACT: 'EXACT'
} as const;

export type CountPrecision = typeof CountPrecision[keyof typeof CountPrecision];
/** The slug, metadata, instructions, and visibility scope for creating a new AI assistant skill. */
export type CreateAgentSkillInput = {
  /** Concise summary describing what the skill does and when the AI assistant should use it. */
  description: string;
  /** Non-empty Markdown instructions for the AI assistant, up to 20,000 characters. */
  instructions: string;
  /** Kebab-case identifier slug matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique within its personal or workspace-shared scope. */
  name: string;
  /** Whether to share the skill across the entire workspace (`true`, requires workspace update permission) instead of keeping it personal to the current member (`false`, default). */
  shared?: boolean;
  /** Human-readable display title of the skill, trimmed and between 1 and 240 characters. */
  title: string;
};

/** The target issue and Markdown message body for creating a new comment. */
export type CreateCommentInput = {
  /** The comment message in Markdown, non-empty and up to 100,000 characters. */
  body: string;
  /** The UUID of the active issue to post the comment on. */
  issueId: string | number;
};

/** The details for creating a new issue in the current workspace. */
export type CreateIssueInput = {
  /** The UUID of an active user workspace member assigned to the issue, or null if unassigned. */
  assigneeId?: string | number | null | undefined;
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: Array<CustomFieldValueInput> | null | undefined;
  /** UUID of the current or an upcoming cycle in the workspace, or null to clear it. */
  cycleId?: string | number | null | undefined;
  /** The issue description in Markdown, up to 100,000 characters. Pass null to clear the description. */
  description?: string | null | undefined;
  /** The issue due date in YYYY-MM-DD format. Pass null to clear it. */
  dueDate?: string | null | undefined;
  /** Estimated effort in positive integer points from 1 to 100, or null to leave unestimated. */
  estimate?: number | null | undefined;
  /** Workspace issue label IDs to add. Up to 100 labels can be assigned. */
  labelIdsToAdd?: Array<string | number> | null | undefined;
  /** The UUID of an active parent issue in the workspace to make this a sub-issue, or null for a top-level issue. */
  parentId?: string | number | null | undefined;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: number | null | undefined;
  /** The UUID of an active project in the workspace to associate the issue with, or null for no project. */
  projectId?: string | number | null | undefined;
  /** Issue status UUID. Omit on creation to submit to the first active triage status. Omit on update to keep the status. */
  statusId?: string | number | null | undefined;
  /** The issue title, trimmed and between 1 and 240 characters. */
  title: string;
};

/** The relationship to establish between two distinct active issues in the workspace. Creating a `DUPLICATE` relation also transitions the source issue into a duplicate or canceled issue status. */
export type CreateIssueRelationInput = {
  /** UUID of the source issue. For `BLOCKS`, this issue blocks `relatedIssueId`; for `DUPLICATE`, this is the duplicate issue. */
  issueId: string | number;
  /** UUID of the target issue. Must differ from `issueId`. For `BLOCKS`, this issue is blocked by `issueId`; for `DUPLICATE`, this is the canonical original issue. */
  relatedIssueId: string | number;
  /** How `issueId` relates to `relatedIssueId`: `BLOCKS`, `DUPLICATE`, or `RELATED`. */
  type: IssueRelationType;
};

/** The name, color, and immutable category for creating a new issue status in the workspace (up to 50 statuses per workspace). */
export type CreateIssueStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: string | null | undefined;
  /** Optional description of when to use this issue status, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** The human-readable name of the issue status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name: string;
  /** The lifecycle category for the new issue status. Cannot be changed after creation. */
  type: IssueStatusType;
};

/** The details for creating a new workspace issue label. */
export type CreateLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color: string;
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name: string;
};

/** The details for creating a new project in the current workspace. */
export type CreateProjectInput = {
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: Array<CustomFieldValueInput> | null | undefined;
  /** Optional Markdown description of the project, trimmed and up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** Workspace project label IDs to add. Up to 100 labels can be assigned. */
  labelIdsToAdd?: Array<string | number> | null | undefined;
  /** Active workspace member leading the project. A leader is also a project member. Pass null to clear the leadership role. */
  leaderId?: string | number | null | undefined;
  /** Up to 100 active workspace member IDs to add. Existing members are ignored. */
  memberIdsToAdd?: Array<string | number> | null | undefined;
  /** The project name, trimmed and between 1 and 120 characters. */
  name: string;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: number | null | undefined;
  /** The planned start date in YYYY-MM-DD format. Pass null to clear it. */
  startDate?: string | null | undefined;
  /** UUID of an active project status in this workspace. On creation, omission uses the first active backlog status. */
  statusId?: string | number | null | undefined;
  /** The target completion date in YYYY-MM-DD format. Pass null to clear it. */
  targetDate?: string | null | undefined;
};

/** The details for creating a new workspace project label. */
export type CreateProjectLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color: string;
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name: string;
};

/** The name, color, and immutable category for creating a new project status in the workspace (up to 50 statuses per workspace). */
export type CreateProjectStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: string | null | undefined;
  /** Optional description of when to use this project status, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** Whether projects may remain in this status without a planned end. Defaults to false on creation. */
  indefinite?: boolean | null | undefined;
  /** The human-readable name of the project status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name: string;
  /** The lifecycle category for the new project status. Cannot be changed after creation. */
  type: ProjectStatusType;
};

/** Display name and platform permission ceiling for creating a non-interactive system account. */
export type CreateSystemAccountInput = {
  /** Human-readable name identifying the integration or system account. */
  name: string;
  /** Explicit platform permissions granted to this system account, capping the permissions its API keys may exercise. Defaults to empty when omitted. */
  permissions?: Array<SystemAccountPermission> | null | undefined;
};

/** Metadata, optional expiration, prefix, and platform permissions for issuing a new system-account API key. */
export type CreateSystemApiKeyInput = {
  /** Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration. */
  expiresAt?: string | null | undefined;
  /** Human-readable display name for the API key. */
  name: string;
  /** Explicit platform permissions granted to this API key, bounded by the owning system account. Uses configured default permissions when omitted; null or empty grants no operations. */
  permissions?: Array<SystemApiKeyPermission> | null | undefined;
  /** Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `sys_` unless configured otherwise. */
  prefix?: string | null | undefined;
  /** ID of an existing `SystemAccount` to own the key. Omit or pass null to create a new system account atomically. */
  systemAccountId?: string | number | null | undefined;
};

/** Metadata, optional expiration, prefix, and scoped permissions for issuing a new personal API key. */
export type CreateUserApiKeyInput = {
  /** Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration. */
  expiresAt?: string | null | undefined;
  /** Human-readable display name for the API key. */
  name: string;
  /** Scoped permissions allowed for this API key. Uses configured default permissions when omitted; pass null or an empty list to inherit all allowed permissions of the owning user. */
  permissions?: Array<UserApiKeyPermission> | null | undefined;
  /** Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `user_` unless configured otherwise. */
  prefix?: string | null | undefined;
};

/** Profile details, initial password, and optional platform roles and permissions for administratively creating a user. */
export type CreateUserInput = {
  /** Unique primary email address for the new user. */
  email: string;
  /** Display name for the new user. */
  name: string;
  /** Initial credential password meeting the active `passwordPolicy` limits. */
  password: string;
  /** Additional explicit platform permissions granted directly to the user. */
  permissions?: Array<UserPermission> | null | undefined;
  /** Initial platform roles to assign to the user. Defaults to the configured default user role when omitted. */
  roles?: Array<UserRole> | null | undefined;
};

/** Owning member, metadata, optional expiration, prefix, and scoped permissions for issuing a new workspace API key. */
export type CreateWorkspaceApiKeyInput = {
  /** Optional UTC expiration timestamp for the API key. Omit or pass null for no expiration. */
  expiresAt?: string | null | undefined;
  /** ID of an existing `WorkspaceMember` to own the key. Omit or pass null to create a `SERVICE_ACCOUNT` member atomically. */
  memberId?: string | number | null | undefined;
  /** Human-readable display name for the API key. */
  name: string;
  /** Scoped workspace permissions allowed for this API key. Uses configured default permissions when omitted; pass null or an empty list to inherit all allowed permissions of the owning member. */
  permissions?: Array<WorkspaceApiKeyPermission> | null | undefined;
  /** Optional public prefix (`^[a-z][a-z0-9_-]*$`, 1–32 chars) prepended to the token. Defaults to `ws_` unless configured otherwise. */
  prefix?: string | null | undefined;
};

/** Source URL and optional metadata for importing a file owned by the current workspace. */
export type CreateWorkspaceFileInput = {
  /** Optional accessibility alternative text up to 1,000 characters. Pass null to clear. */
  alt?: string | null | undefined;
  /** Display file name including extension. Defaults to the name from `originalSource` on creation, or keeps the current name when omitted on update. */
  filename?: string | null | undefined;
  /** HTTP or HTTPS source URL to import into permanent file storage (typically `TemporaryFileUpload.resourceUrl`). */
  originalSource: string;
};

/** Display name and optional URL slug for creating a new workspace. */
export type CreateWorkspaceInput = {
  /** ISO 639-1 language code for the new workspace. Defaults to en. */
  language?: string | null | undefined;
  /** Human-readable display name for the new workspace. */
  name: string;
  /** Optional unique URL-safe workspace slug. Generated automatically when omitted. */
  slug?: string | null | undefined;
  /** IANA time zone for the new workspace. Defaults to UTC. */
  timezone?: string | null | undefined;
};

/** Recipient email, initial roles, and optional expiration lifetime for inviting someone to join the selected workspace. */
export type CreateWorkspaceInvitationInput = {
  /** Email address authorized to accept the invitation. */
  email: string;
  /** Invitation validity duration in positive whole seconds. Defaults to 48 hours (172,800 seconds) when omitted. */
  expiresIn?: number | null | undefined;
  /** Non-empty list of workspace roles granted to the invitee upon accepting. */
  roles: Array<WorkspaceRole>;
};

/** Domain resource types in this application that support workspace custom field definitions. */
export const CustomFieldOwnerType = {
  /** Custom fields attached to `Issue` resources. */
  ISSUE: 'ISSUE',
  /** Custom fields attached to `Project` resources. */
  PROJECT: 'PROJECT'
} as const;

export type CustomFieldOwnerType = typeof CustomFieldOwnerType[keyof typeof CustomFieldOwnerType];
/** Data type and validation shape of a workspace custom field definition. */
export const CustomFieldType = {
  /** True or false boolean flag. */
  BOOLEAN: 'BOOLEAN',
  /** Calendar date string in ISO `YYYY-MM-DD` format. */
  DATE: 'DATE',
  /** ISO-8601 UTC date-time timestamp. */
  DATETIME: 'DATETIME',
  /** Ordered list of ISO-8601 UTC date-time timestamps. */
  DATETIME_LIST: 'DATETIME_LIST',
  /** Ordered list of calendar date strings in ISO `YYYY-MM-DD` format. */
  DATE_LIST: 'DATE_LIST',
  /** Decimal numeric value. */
  DECIMAL: 'DECIMAL',
  /** Ordered list of decimal numeric values. */
  DECIMAL_LIST: 'DECIMAL_LIST',
  /** 64-bit safe whole-number integer value. */
  INTEGER: 'INTEGER',
  /** Ordered list of whole-number integer values. */
  INTEGER_LIST: 'INTEGER_LIST',
  /** Arbitrary valid JSON value. */
  JSON: 'JSON',
  /** Structured monetary amount with a currency code and numeric amount. */
  MONEY: 'MONEY',
  /** Single-line plain text value. */
  TEXT: 'TEXT',
  /** Multi-line text value. */
  TEXTAREA: 'TEXTAREA',
  /** Ordered list of single-line plain text values. */
  TEXT_LIST: 'TEXT_LIST',
  /** Validated HTTP or HTTPS URL string. */
  URL: 'URL',
  /** Ordered list of validated HTTP or HTTPS URL strings. */
  URL_LIST: 'URL_LIST'
} as const;

export type CustomFieldType = typeof CustomFieldType[keyof typeof CustomFieldType];
/** A single custom field value assignment identified by `definitionId` or `key`. */
export type CustomFieldValueInput = {
  /** ID of the target `CustomFieldDefinition`. Provide either `definitionId` or `key`. */
  definitionId?: string | number | null | undefined;
  /** Machine-readable `key` of the target `CustomFieldDefinition`. Provide either `key` or `definitionId`. */
  key?: string | null | undefined;
  /** Serialized JSON or scalar string value to store for the custom field, or null to clear an optional custom field. */
  value?: string | null | undefined;
};

/** Start a repeating cycle schedule for the current workspace. */
export type EnableCyclesInput = {
  /** Number of weeks per cycle, from one to eight. */
  durationWeeks: number;
  /** First day of cycle one, today or within the next year in the workspace time zone. */
  startDate: string;
};

/** Processing and storage lifecycle status of a managed file. Only `READY` files expose a downloadable `url`. */
export const FileStatus = {
  /** File has been marked for deletion and is awaiting background object-storage cleanup. */
  DELETING: 'DELETING',
  /** File ingestion or validation failed permanently. */
  FAILED: 'FAILED',
  /** File record has been created and is queued for ingestion. */
  PENDING: 'PENDING',
  /** File content is currently being downloaded, validated, and stored. */
  PROCESSING: 'PROCESSING',
  /** File is stored and available for download via a signed URL. */
  READY: 'READY'
} as const;

export type FileStatus = typeof FileStatus[keyof typeof FileStatus];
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
  CANCELED_AT: 'CANCELED_AT',
  /** Order issues by `completed_at`. */
  COMPLETED_AT: 'COMPLETED_AT',
  /** Order issues by `created_at`. */
  CREATED_AT: 'CREATED_AT',
  /** Order issues by `due_date`. */
  DUE_DATE: 'DUE_DATE',
  /** Order issues by `estimate`. */
  ESTIMATE: 'ESTIMATE',
  /** Order issues by unique identifier. */
  ID: 'ID',
  /** Order issues by `number`. */
  NUMBER: 'NUMBER',
  /** Order issues by `position`. */
  POSITION: 'POSITION',
  /** Order issues by `priority`. */
  PRIORITY: 'PRIORITY',
  /** Order issues by `started_at`. */
  STARTED_AT: 'STARTED_AT',
  /** Order issues by `sub_issue_position`. */
  SUB_ISSUE_POSITION: 'SUB_ISSUE_POSITION',
  /** Order issues by `title`. */
  TITLE: 'TITLE',
  /** Order issues by `updated_at`. */
  UPDATED_AT: 'UPDATED_AT'
} as const;

export type IssueOrderField = typeof IssueOrderField[keyof typeof IssueOrderField];
/** The type of relationship between two issues. */
export const IssueRelationType = {
  /** Directed dependency where the source `issue` blocks progress on the target `relatedIssue`. */
  BLOCKS: 'BLOCKS',
  /** Directed link marking the source `issue` as a duplicate of the canonical target `relatedIssue`, transitioning the source issue into a duplicate or canceled issue status. */
  DUPLICATE: 'DUPLICATE',
  /** Symmetric non-directional link between two related issues, stored canonically by UUID order. */
  RELATED: 'RELATED'
} as const;

export type IssueRelationType = typeof IssueRelationType[keyof typeof IssueRelationType];
/** The lifecycle category of an issue status, determining how issue timestamps and duplicate relations behave. */
export const IssueStatusType = {
  /** Deferred open category for accepted issues that are not yet scheduled for active work. */
  BACKLOG: 'BACKLOG',
  /** Closed category for work that will not be completed; records `canceledAt` and clears `completedAt`. */
  CANCELED: 'CANCELED',
  /** Closed finished category for resolved work; records `completedAt` (and `startedAt` if not already set) and clears `canceledAt`. */
  COMPLETED: 'COMPLETED',
  /** Closed category for issues marked as duplicates of another issue; records `canceledAt` and clears `completedAt`. */
  DUPLICATE: 'DUPLICATE',
  /** Active in-progress category; records `startedAt` when an issue first enters it and clears `completedAt` and `canceledAt`. */
  STARTED: 'STARTED',
  /** Incoming intake category for newly reported issues awaiting review before entering the backlog or active queue. */
  TRIAGE: 'TRIAGE',
  /** Planned open category for issues ready to be picked up next; clears `startedAt`, `completedAt`, and `canceledAt`. */
  UNSTARTED: 'UNSTARTED'
} as const;

export type IssueStatusType = typeof IssueStatusType[keyof typeof IssueStatusType];
/** A decision on an active issue in the workspace triage inbox. */
export const IssueTriageAction = {
  /** Move to the first active backlog or unstarted status. */
  ACCEPT: 'ACCEPT',
  /** Move to the first active canceled status. */
  DECLINE: 'DECLINE',
  /** Link to an original issue and move to duplicate or canceled. */
  DUPLICATE: 'DUPLICATE',
  /** Hide from the ready queue until a future time. */
  SNOOZE: 'SNOOZE',
  /** Return to the ready queue immediately. */
  UNSNOOZE: 'UNSNOOZE'
} as const;

export type IssueTriageAction = typeof IssueTriageAction[keyof typeof IssueTriageAction];
/** A workspace triage inbox view evaluated at query time. */
export const IssueTriageView = {
  /** Issues awaiting review, including expired snoozes. */
  READY: 'READY',
  /** Issues snoozed until a future time. */
  SNOOZED: 'SNOOZED'
} as const;

export type IssueTriageView = typeof IssueTriageView[keyof typeof IssueTriageView];
/** Relative anchor for manually reordering an issue or sub-issue. Supply exactly one of `beforeId` or `afterId`. */
export type MoveIssueInput = {
  /** UUID of the active anchor issue (or sibling sub-issue) after which the moved issue should be placed. */
  afterId?: string | number | null | undefined;
  /** UUID of the active anchor issue (or sibling sub-issue) before which the moved issue should be placed. */
  beforeId?: string | number | null | undefined;
};

/** Relative anchor for reordering an issue status within its `type` category. Supply exactly one of `beforeId` or `afterId`. */
export type MoveIssueStatusInput = {
  /** UUID of another issue status in the same `type` category after which the status should be placed. */
  afterId?: string | number | null | undefined;
  /** UUID of another issue status in the same `type` category before which the status should be placed. */
  beforeId?: string | number | null | undefined;
};

/** Relative anchor for reordering a project status within its `type` category. Supply exactly one of `beforeId` or `afterId`. */
export type MoveProjectStatusInput = {
  /** UUID of another project status in the same `type` category after which the status should be placed. */
  afterId?: string | number | null | undefined;
  /** UUID of another project status in the same `type` category before which the status should be placed. */
  beforeId?: string | number | null | undefined;
};

/** Scopes supported by the workspace OAuth provider. */
export const OAuthScope = {
  /** Grants the `agent-skill:read` permission. */
  AGENT_SKILL__READ: 'AGENT_SKILL__READ',
  /** Grants the `agent-skill:write` permission. */
  AGENT_SKILL__WRITE: 'AGENT_SKILL__WRITE',
  /** Grants the `comment:read` permission. */
  COMMENT__READ: 'COMMENT__READ',
  /** Grants the `comment:write` permission. */
  COMMENT__WRITE: 'COMMENT__WRITE',
  /** Grants the `cycle:read` permission. */
  CYCLE__READ: 'CYCLE__READ',
  /** Grants the `issue-history:read` permission. */
  ISSUE_HISTORY__READ: 'ISSUE_HISTORY__READ',
  /** Grants the `issue-label:read` permission. */
  ISSUE_LABEL__READ: 'ISSUE_LABEL__READ',
  /** Grants the `issue-label:write` permission. */
  ISSUE_LABEL__WRITE: 'ISSUE_LABEL__WRITE',
  /** Grants the `issue-status:read` permission. */
  ISSUE_STATUS__READ: 'ISSUE_STATUS__READ',
  /** Grants the `issue:read` permission. */
  ISSUE__READ: 'ISSUE__READ',
  /** Grants the `issue:write` permission. */
  ISSUE__WRITE: 'ISSUE__WRITE',
  /** Allows refreshing OAuth tokens without an active browser session. */
  OFFLINE_ACCESS: 'OFFLINE_ACCESS',
  /** Grants the `project-history:read` permission. */
  PROJECT_HISTORY__READ: 'PROJECT_HISTORY__READ',
  /** Grants the `project-label:read` permission. */
  PROJECT_LABEL__READ: 'PROJECT_LABEL__READ',
  /** Grants the `project-label:write` permission. */
  PROJECT_LABEL__WRITE: 'PROJECT_LABEL__WRITE',
  /** Grants the `project-status:read` permission. */
  PROJECT_STATUS__READ: 'PROJECT_STATUS__READ',
  /** Grants the `project:read` permission. */
  PROJECT__READ: 'PROJECT__READ',
  /** Grants the `project:write` permission. */
  PROJECT__WRITE: 'PROJECT__WRITE',
  /** Grants the `workspace-file:read` permission. */
  WORKSPACE_FILE__READ: 'WORKSPACE_FILE__READ',
  /** Grants the `workspace-file:write` permission. */
  WORKSPACE_FILE__WRITE: 'WORKSPACE_FILE__WRITE'
} as const;

export type OAuthScope = typeof OAuthScope[keyof typeof OAuthScope];
/** Whether connection results sort in ascending or descending order. */
export const OrderDirection = {
  /** Ascending order (smallest to largest, A to Z, or earliest to latest for timestamps). */
  ASC: 'ASC',
  /** Descending order (largest to smallest, Z to A, or latest to earliest for timestamps). */
  DESC: 'DESC'
} as const;

export type OrderDirection = typeof OrderDirection[keyof typeof OrderDirection];
/** The lifecycle category of a project status. */
export const ProjectStatusType = {
  /** Work being considered for future planning. */
  BACKLOG: 'BACKLOG',
  /** Work that will not be completed. */
  CANCELED: 'CANCELED',
  /** Work that has been finished. */
  COMPLETED: 'COMPLETED',
  /** Work planned but not yet started. */
  PLANNED: 'PLANNED',
  /** Work in progress. */
  STARTED: 'STARTED'
} as const;

export type ProjectStatusType = typeof ProjectStatusType[keyof typeof ProjectStatusType];
/** Replacement password for administratively resetting a user's credential password. */
export type SetUserPasswordInput = {
  /** Replacement password meeting the active `passwordPolicy` length limits. */
  password: string;
};

/** Complete replacement list of explicit platform permissions for a user account. */
export type SetUserPermissionsInput = {
  /** Complete list of explicit platform permissions to store on the user (an empty list removes all direct grants). */
  permissions: Array<UserPermission>;
};

/** Complete replacement list of platform roles for a user account. */
export type SetUserRolesInput = {
  /** Complete list of platform roles to assign to the user. */
  roles: Array<UserRole>;
};

/** Complete replacement list of explicit workspace permission overrides for a workspace member. */
export type SetWorkspaceMemberPermissionsInput = {
  /** Complete list of explicit workspace permissions to store on the member (an empty list removes all direct overrides). */
  permissions: Array<WorkspacePermission>;
};

/** Complete replacement list of workspace roles for a workspace member. */
export type SetWorkspaceMemberRolesInput = {
  /** Non-empty replacement list of workspace roles to assign to the member. */
  roles: Array<WorkspaceRole>;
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
  CREATED_AT: 'CREATED_AT',
  /** Order system accounts by unique identifier. */
  ID: 'ID'
} as const;

export type SystemAccountOrderField = typeof SystemAccountOrderField[keyof typeof SystemAccountOrderField];
/** Platform-level permissions that can be granted to non-interactive system accounts. */
export const SystemAccountPermission = {
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: 'USER__DELETE',
  /** Allows reading platform user accounts and profiles. */
  USER__READ: 'USER__READ',
  /** Allows updating platform user profile fields. */
  USER__UPDATE: 'USER__UPDATE',
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: 'WORKSPACE__DELETE_ANY',
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: 'WORKSPACE__READ_ANY',
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: 'WORKSPACE__UPDATE_ANY'
} as const;

export type SystemAccountPermission = typeof SystemAccountPermission[keyof typeof SystemAccountPermission];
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
  CREATED_AT: 'CREATED_AT',
  /** Order system api keys by unique identifier. */
  ID: 'ID',
  /** Order system api keys by `last_modified_at`. */
  LAST_MODIFIED_AT: 'LAST_MODIFIED_AT',
  /** Order system api keys by `last_used_at`. */
  LAST_USED_AT: 'LAST_USED_AT',
  /** Order system api keys by `revoked_at`. */
  REVOKED_AT: 'REVOKED_AT'
} as const;

export type SystemApiKeyOrderField = typeof SystemApiKeyOrderField[keyof typeof SystemApiKeyOrderField];
/** Platform-level permissions that can be scoped onto a system-account API key. */
export const SystemApiKeyPermission = {
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: 'USER__DELETE',
  /** Allows reading platform user accounts and profiles. */
  USER__READ: 'USER__READ',
  /** Allows updating platform user profile fields. */
  USER__UPDATE: 'USER__UPDATE',
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: 'WORKSPACE__DELETE_ANY',
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: 'WORKSPACE__READ_ANY',
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: 'WORKSPACE__UPDATE_ANY'
} as const;

export type SystemApiKeyPermission = typeof SystemApiKeyPermission[keyof typeof SystemApiKeyPermission];
/** File name, byte size, and MIME type for requesting a presigned temporary upload target. */
export type TemporaryFileUploadInput = {
  /** Exact file size in bytes to authorize for upload. */
  fileSize: number;
  /** MIME media type of the file to upload (such as `image/png` or `application/pdf`). */
  mimeType: string;
  /** Original file name including extension. */
  name: string;
};

/** A triage decision and any details required by the action. */
export type TriageIssueInput = {
  /** The decision to apply to this issue. */
  action: IssueTriageAction;
  /** The original issue UUID, required only for DUPLICATE. */
  relatedIssueId?: string | number | null | undefined;
  /** Future UTC deadline, required only for SNOOZE. */
  until?: string | null | undefined;
};

/** The changes to apply to an existing AI assistant skill. Omitted fields keep their current values. */
export type UpdateAgentSkillInput = {
  /** Concise summary describing what the skill does and when the AI assistant should use it. */
  description?: string | null | undefined;
  /** Non-empty Markdown instructions for the AI assistant, up to 20,000 characters. */
  instructions?: string | null | undefined;
  /** Kebab-case identifier slug matching `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique within its personal or workspace-shared scope. */
  name?: string | null | undefined;
  /** Updated visibility scope: `true` converts the skill to workspace-shared (requires workspace update permission), `false` converts it to a personal skill owned by the current member, and omitting it keeps the current scope. */
  shared?: boolean | null | undefined;
  /** Human-readable display title of the skill, trimmed and between 1 and 240 characters. */
  title?: string | null | undefined;
};

/** The replacement Markdown body for an existing comment. Omit `body` to keep the current content. */
export type UpdateCommentInput = {
  /** The comment message in Markdown, non-empty and up to 100,000 characters. */
  body?: string | null | undefined;
};

/** The changes to apply to an existing active issue. Omit a field to keep its current value; pass null on nullable associations or attributes (`description`, `projectId`, `cycleId`, `parentId`, `assigneeId`, `dueDate`, `estimate`, `priority`) to clear them. */
export type UpdateIssueInput = {
  /** The UUID of an active user workspace member assigned to the issue, or null if unassigned. */
  assigneeId?: string | number | null | undefined;
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: Array<CustomFieldValueInput> | null | undefined;
  /** UUID of the current or an upcoming cycle in the workspace, or null to clear it. */
  cycleId?: string | number | null | undefined;
  /** The issue description in Markdown, up to 100,000 characters. Pass null to clear the description. */
  description?: string | null | undefined;
  /** The issue due date in YYYY-MM-DD format. Pass null to clear it. */
  dueDate?: string | null | undefined;
  /** Estimated effort in positive integer points from 1 to 100, or null to leave unestimated. */
  estimate?: number | null | undefined;
  /** Workspace issue label IDs to add. Up to 100 labels can be assigned. */
  labelIdsToAdd?: Array<string | number> | null | undefined;
  /** Workspace issue label IDs to remove. Up to 100 labels can be assigned. */
  labelIdsToRemove?: Array<string | number> | null | undefined;
  /** The UUID of an active parent issue in the workspace to make this a sub-issue, or null for a top-level issue. */
  parentId?: string | number | null | undefined;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: number | null | undefined;
  /** The UUID of an active project in the workspace to associate the issue with, or null for no project. */
  projectId?: string | number | null | undefined;
  /** Issue status UUID. Omit on creation to submit to the first active triage status. Omit on update to keep the status. */
  statusId?: string | number | null | undefined;
  /** The issue title, trimmed and between 1 and 240 characters. */
  title?: string | null | undefined;
};

/** Changes to an existing issue relation’s type or endpoints. Omitted fields keep their current values, and the resulting source and target issues must remain distinct and active. */
export type UpdateIssueRelationInput = {
  /** UUID of the source issue. For `BLOCKS`, this issue blocks `relatedIssueId`; for `DUPLICATE`, this is the duplicate issue. */
  issueId?: string | number | null | undefined;
  /** UUID of the target issue. Must differ from `issueId`. For `BLOCKS`, this issue is blocked by `issueId`; for `DUPLICATE`, this is the canonical original issue. */
  relatedIssueId?: string | number | null | undefined;
  /** How `issueId` relates to `relatedIssueId`: `BLOCKS`, `DUPLICATE`, or `RELATED`. */
  type?: IssueRelationType | null | undefined;
};

/** The changes to apply to an existing issue status. Omitted fields keep their current values; the status’s `type` cannot be changed. */
export type UpdateIssueStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: string | null | undefined;
  /** Optional description of when to use this issue status, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** The human-readable name of the issue status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name?: string | null | undefined;
};

/** The changes to apply to an existing workspace issue label. Omit a field to keep its current value; pass null on `description` to clear it. */
export type UpdateLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color?: string | null | undefined;
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name?: string | null | undefined;
};

/** Updates an active project. Omitted fields stay unchanged. Clearing or changing the leader keeps the previous leader as a member unless explicitly removed. */
export type UpdateProjectInput = {
  /** Custom field values to set or clear on the resource. Omitted custom fields remain unchanged on updates. */
  customFields?: Array<CustomFieldValueInput> | null | undefined;
  /** Optional Markdown description of the project, trimmed and up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** Workspace project label IDs to add. Up to 100 labels can be assigned. */
  labelIdsToAdd?: Array<string | number> | null | undefined;
  /** Workspace project label IDs to remove. Up to 100 labels can be assigned. */
  labelIdsToRemove?: Array<string | number> | null | undefined;
  /** Active workspace member leading the project. A leader is also a project member. Pass null to clear the leadership role. */
  leaderId?: string | number | null | undefined;
  /** Up to 100 active workspace member IDs to add. Existing members are ignored. */
  memberIdsToAdd?: Array<string | number> | null | undefined;
  /** Up to 100 workspace member IDs to remove. Cannot include the resulting leader or a member being added. */
  memberIdsToRemove?: Array<string | number> | null | undefined;
  /** The project name, trimmed and between 1 and 120 characters. */
  name?: string | null | undefined;
  /** Use 0 for Urgent, 1 for High, 2 for Medium, or 3 for Low. Pass null to clear it. */
  priority?: number | null | undefined;
  /** The planned start date in YYYY-MM-DD format. Pass null to clear it. */
  startDate?: string | null | undefined;
  /** UUID of an active project status in this workspace. On creation, omission uses the first active backlog status. */
  statusId?: string | number | null | undefined;
  /** The target completion date in YYYY-MM-DD format. Pass null to clear it. */
  targetDate?: string | null | undefined;
};

/** The changes to apply to an existing workspace project label. Omit a field to keep its current value; pass null on `description` to clear it. */
export type UpdateProjectLabelInput = {
  /** The label color as a 6-digit hexadecimal CSS color, such as `#EB5757`. */
  color?: string | null | undefined;
  /** Optional description of the label’s purpose, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** The label name, trimmed and between 1 and 120 characters, unique within the workspace. */
  name?: string | null | undefined;
};

/** The changes to apply to an existing project status. Omitted fields keep their current values; the status’s `type` cannot be changed. */
export type UpdateProjectStatusInput = {
  /** The display color as a 6-digit hexadecimal CSS color, such as `#5E6AD2`. Defaults to `#64748b` on creation, or keeps the current color when omitted on update. */
  color?: string | null | undefined;
  /** Optional description of when to use this project status, up to 5,000 characters. Pass null to clear. */
  description?: string | null | undefined;
  /** Whether projects may remain in this status without a planned end. Defaults to false on creation. */
  indefinite?: boolean | null | undefined;
  /** The human-readable name of the project status, trimmed and between 1 and 120 characters, case-insensitively unique within the workspace. */
  name?: string | null | undefined;
};

/** Changes to apply to an existing platform system account. Omit a field to keep its current value. */
export type UpdateSystemAccountInput = {
  /** Whether API keys owned by this system account are allowed to authenticate (`false` disables all its keys immediately). */
  enabled?: boolean | null | undefined;
  /** Replacement human-readable name for the system account. */
  name?: string | null | undefined;
  /** Replacement platform permission ceiling for this system account. Pass null or an empty list to remove all grants. */
  permissions?: Array<SystemAccountPermission> | null | undefined;
};

/** Changes to apply to an active system-account API key. Omit a field to keep its current value. */
export type UpdateSystemApiKeyInput = {
  /** Replacement UTC expiration timestamp, or null to remove expiration. */
  expiresAt?: string | null | undefined;
  /** Replacement display name for the API key. */
  name?: string | null | undefined;
  /** Replacement explicit platform permissions for this API key. Pass null or an empty list to remove all permissions. */
  permissions?: Array<SystemApiKeyPermission> | null | undefined;
};

/** Changes to apply to an active personal API key. Omit a field to keep its current value. */
export type UpdateUserApiKeyInput = {
  /** Replacement UTC expiration timestamp, or null to remove expiration. */
  expiresAt?: string | null | undefined;
  /** Replacement display name for the API key. */
  name?: string | null | undefined;
  /** Replacement scoped permissions for this API key, or null to inherit all allowed permissions of the owning user. */
  permissions?: Array<UserApiKeyPermission> | null | undefined;
};

/** Profile and email fields an administrator can update on a user account. Omit a field to keep its current value. */
export type UpdateUserInput = {
  /** Replacement primary email address for the user. */
  email?: string | null | undefined;
  /** Whether the user's email address is marked as verified. */
  emailVerified?: boolean | null | undefined;
  /** Replacement avatar image URL, or null to clear it. */
  image?: string | null | undefined;
  /** Replacement display name for the user. */
  name?: string | null | undefined;
};

/** Changes to apply to an active workspace API key. Omit a field to keep its current value. */
export type UpdateWorkspaceApiKeyInput = {
  /** Replacement UTC expiration timestamp, or null to remove expiration. */
  expiresAt?: string | null | undefined;
  /** Replacement display name for the API key. */
  name?: string | null | undefined;
  /** Replacement scoped workspace permissions for this API key, or null to inherit all allowed permissions of the owning member. */
  permissions?: Array<WorkspaceApiKeyPermission> | null | undefined;
};

/** The metadata changes to apply to a workspace-owned file. Omit a field to keep its current value. */
export type UpdateWorkspaceFileInput = {
  /** Optional accessibility alternative text up to 1,000 characters. Pass null to clear. */
  alt?: string | null | undefined;
  /** Display file name including extension. Defaults to the name from `originalSource` on creation, or keeps the current name when omitted on update. */
  filename?: string | null | undefined;
};

/** Replacement display name or URL slug for an existing workspace. Omit a field to keep its current value. */
export type UpdateWorkspaceInput = {
  /** Replacement ISO 639-1 language code for the workspace. */
  language?: string | null | undefined;
  /** Replacement display name for the workspace. */
  name?: string | null | undefined;
  /** Replacement unique URL-safe slug for the workspace. */
  slug?: string | null | undefined;
  /** Replacement IANA time zone for the workspace. */
  timezone?: string | null | undefined;
};

/** Workspace-scoped display name, contact email, or lifecycle status changes for an existing workspace member. Omit a field to keep its current value. */
export type UpdateWorkspaceMemberInput = {
  /** Replacement contact email shared inside this workspace (independent of login email), or null to clear it. */
  email?: string | null | undefined;
  /** Replacement display name inside this workspace; does not modify the global user profile. */
  name?: string | null | undefined;
  /** Updated lifecycle status (`ACTIVE` or `DISABLED`). */
  status?: WorkspaceMemberStatus | null | undefined;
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
  CREATED_AT: 'CREATED_AT',
  /** Order user api keys by unique identifier. */
  ID: 'ID',
  /** Order user api keys by `last_modified_at`. */
  LAST_MODIFIED_AT: 'LAST_MODIFIED_AT',
  /** Order user api keys by `last_used_at`. */
  LAST_USED_AT: 'LAST_USED_AT',
  /** Order user api keys by `revoked_at`. */
  REVOKED_AT: 'REVOKED_AT'
} as const;

export type UserApiKeyOrderField = typeof UserApiKeyOrderField[keyof typeof UserApiKeyOrderField];
/** Platform and workspace permissions that can be scoped onto a user-owned API key. */
export const UserApiKeyPermission = {
  /** Grants the `agent-skill:read` permission. */
  AGENT_SKILL__READ: 'AGENT_SKILL__READ',
  /** Grants the `agent-skill:write` permission. */
  AGENT_SKILL__WRITE: 'AGENT_SKILL__WRITE',
  /** Grants the `comment:read` permission. */
  COMMENT__READ: 'COMMENT__READ',
  /** Grants the `comment:write` permission. */
  COMMENT__WRITE: 'COMMENT__WRITE',
  /** Grants the `cycle:read` permission. */
  CYCLE__READ: 'CYCLE__READ',
  /** Grants the `issue-history:read` permission. */
  ISSUE_HISTORY__READ: 'ISSUE_HISTORY__READ',
  /** Grants the `issue-label:read` permission. */
  ISSUE_LABEL__READ: 'ISSUE_LABEL__READ',
  /** Grants the `issue-label:write` permission. */
  ISSUE_LABEL__WRITE: 'ISSUE_LABEL__WRITE',
  /** Grants the `issue-status:read` permission. */
  ISSUE_STATUS__READ: 'ISSUE_STATUS__READ',
  /** Grants the `issue:manage` permission. */
  ISSUE__MANAGE: 'ISSUE__MANAGE',
  /** Grants the `issue:read` permission. */
  ISSUE__READ: 'ISSUE__READ',
  /** Grants the `issue:write` permission. */
  ISSUE__WRITE: 'ISSUE__WRITE',
  /** Grants the `project-history:read` permission. */
  PROJECT_HISTORY__READ: 'PROJECT_HISTORY__READ',
  /** Grants the `project-label:read` permission. */
  PROJECT_LABEL__READ: 'PROJECT_LABEL__READ',
  /** Grants the `project-label:write` permission. */
  PROJECT_LABEL__WRITE: 'PROJECT_LABEL__WRITE',
  /** Grants the `project-status:read` permission. */
  PROJECT_STATUS__READ: 'PROJECT_STATUS__READ',
  /** Grants the `project:manage` permission. */
  PROJECT__MANAGE: 'PROJECT__MANAGE',
  /** Grants the `project:read` permission. */
  PROJECT__READ: 'PROJECT__READ',
  /** Grants the `project:write` permission. */
  PROJECT__WRITE: 'PROJECT__WRITE',
  /** Allows listing and inspecting user sessions. */
  SESSION__READ: 'SESSION__READ',
  /** Allows revoking active sessions belonging to other users. */
  SESSION__REVOKE: 'SESSION__REVOKE',
  /** Allows listing and reading system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__READ: 'SYSTEM_ACCOUNT_API_KEY__READ',
  /** Allows creating, updating, and revoking system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__WRITE: 'SYSTEM_ACCOUNT_API_KEY__WRITE',
  /** Allows listing and reading platform system accounts. */
  SYSTEM_ACCOUNT__READ: 'SYSTEM_ACCOUNT__READ',
  /** Allows creating, updating, and deleting platform system accounts. */
  SYSTEM_ACCOUNT__WRITE: 'SYSTEM_ACCOUNT__WRITE',
  /** Allows listing and reading user-scoped API keys across users. */
  USER_API_KEY__READ: 'USER_API_KEY__READ',
  /** Allows creating, updating, and revoking user-scoped API keys. */
  USER_API_KEY__WRITE: 'USER_API_KEY__WRITE',
  /** Allows banning and unbanning platform user accounts. */
  USER__BAN: 'USER__BAN',
  /** Allows creating new platform user accounts. */
  USER__CREATE: 'USER__CREATE',
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: 'USER__DELETE',
  /** Allows impersonating non-administrator user sessions. */
  USER__IMPERSONATE: 'USER__IMPERSONATE',
  /** Allows impersonating administrator user sessions. */
  USER__IMPERSONATE_ADMIN: 'USER__IMPERSONATE_ADMIN',
  /** Allows reading platform user accounts and profiles. */
  USER__READ: 'USER__READ',
  /** Allows changing another user's email address and verification status. */
  USER__SET_EMAIL: 'USER__SET_EMAIL',
  /** Allows setting or resetting another user's password. */
  USER__SET_PASSWORD: 'USER__SET_PASSWORD',
  /** Allows granting and revoking explicit platform permissions on user accounts. */
  USER__SET_PERMISSIONS: 'USER__SET_PERMISSIONS',
  /** Allows assigning and modifying platform roles on user accounts. */
  USER__SET_ROLES: 'USER__SET_ROLES',
  /** Allows updating platform user profile fields. */
  USER__UPDATE: 'USER__UPDATE',
  /** Allows listing and reading workspace-scoped API keys. */
  WORKSPACE_API_KEY__READ: 'WORKSPACE_API_KEY__READ',
  /** Allows creating, updating, and revoking workspace-scoped API keys. */
  WORKSPACE_API_KEY__WRITE: 'WORKSPACE_API_KEY__WRITE',
  /** Grants the `workspace-file:read` permission. */
  WORKSPACE_FILE__READ: 'WORKSPACE_FILE__READ',
  /** Grants the `workspace-file:write` permission. */
  WORKSPACE_FILE__WRITE: 'WORKSPACE_FILE__WRITE',
  /** Allows creating and canceling workspace member invitations. */
  WORKSPACE_MEMBER__INVITE: 'WORKSPACE_MEMBER__INVITE',
  /** Allows listing and reading members in the current workspace. */
  WORKSPACE_MEMBER__READ: 'WORKSPACE_MEMBER__READ',
  /** Allows granting and revoking explicit workspace permissions on members. */
  WORKSPACE_MEMBER__SET_PERMISSIONS: 'WORKSPACE_MEMBER__SET_PERMISSIONS',
  /** Allows assigning and modifying workspace roles on members. */
  WORKSPACE_MEMBER__SET_ROLES: 'WORKSPACE_MEMBER__SET_ROLES',
  /** Allows adding, updating, and removing members in the current workspace. */
  WORKSPACE_MEMBER__WRITE: 'WORKSPACE_MEMBER__WRITE',
  /** Allows reading service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__READ: 'WORKSPACE_SERVICE_ACCOUNT__READ',
  /** Allows creating, updating, and deleting service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__WRITE: 'WORKSPACE_SERVICE_ACCOUNT__WRITE',
  /** Allows creating new workspaces. */
  WORKSPACE__CREATE: 'WORKSPACE__CREATE',
  /** Allows permanently deleting the current workspace. */
  WORKSPACE__DELETE: 'WORKSPACE__DELETE',
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: 'WORKSPACE__DELETE_ANY',
  /** Allows reading the current workspace's profile and metadata. */
  WORKSPACE__READ: 'WORKSPACE__READ',
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: 'WORKSPACE__READ_ANY',
  /** Allows updating the current workspace's settings and configuration. */
  WORKSPACE__UPDATE: 'WORKSPACE__UPDATE',
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: 'WORKSPACE__UPDATE_ANY'
} as const;

export type UserApiKeyPermission = typeof UserApiKeyPermission[keyof typeof UserApiKeyPermission];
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
  CREATED_AT: 'CREATED_AT',
  /** Order users by unique identifier. */
  ID: 'ID'
} as const;

export type UserOrderField = typeof UserOrderField[keyof typeof UserOrderField];
/** Platform-wide permissions that can be granted to user accounts via roles or explicit overrides. */
export const UserPermission = {
  /** Allows listing and inspecting user sessions. */
  SESSION__READ: 'SESSION__READ',
  /** Allows revoking active sessions belonging to other users. */
  SESSION__REVOKE: 'SESSION__REVOKE',
  /** Allows listing and reading system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__READ: 'SYSTEM_ACCOUNT_API_KEY__READ',
  /** Allows creating, updating, and revoking system-account API keys. */
  SYSTEM_ACCOUNT_API_KEY__WRITE: 'SYSTEM_ACCOUNT_API_KEY__WRITE',
  /** Allows listing and reading platform system accounts. */
  SYSTEM_ACCOUNT__READ: 'SYSTEM_ACCOUNT__READ',
  /** Allows creating, updating, and deleting platform system accounts. */
  SYSTEM_ACCOUNT__WRITE: 'SYSTEM_ACCOUNT__WRITE',
  /** Allows listing and reading user-scoped API keys across users. */
  USER_API_KEY__READ: 'USER_API_KEY__READ',
  /** Allows creating, updating, and revoking user-scoped API keys. */
  USER_API_KEY__WRITE: 'USER_API_KEY__WRITE',
  /** Allows banning and unbanning platform user accounts. */
  USER__BAN: 'USER__BAN',
  /** Allows creating new platform user accounts. */
  USER__CREATE: 'USER__CREATE',
  /** Allows permanently deleting platform user accounts. */
  USER__DELETE: 'USER__DELETE',
  /** Allows impersonating non-administrator user sessions. */
  USER__IMPERSONATE: 'USER__IMPERSONATE',
  /** Allows impersonating administrator user sessions. */
  USER__IMPERSONATE_ADMIN: 'USER__IMPERSONATE_ADMIN',
  /** Allows reading platform user accounts and profiles. */
  USER__READ: 'USER__READ',
  /** Allows changing another user's email address and verification status. */
  USER__SET_EMAIL: 'USER__SET_EMAIL',
  /** Allows setting or resetting another user's password. */
  USER__SET_PASSWORD: 'USER__SET_PASSWORD',
  /** Allows granting and revoking explicit platform permissions on user accounts. */
  USER__SET_PERMISSIONS: 'USER__SET_PERMISSIONS',
  /** Allows assigning and modifying platform roles on user accounts. */
  USER__SET_ROLES: 'USER__SET_ROLES',
  /** Allows updating platform user profile fields. */
  USER__UPDATE: 'USER__UPDATE',
  /** Allows creating new workspaces. */
  WORKSPACE__CREATE: 'WORKSPACE__CREATE',
  /** Allows permanently deleting any workspace across the platform. */
  WORKSPACE__DELETE_ANY: 'WORKSPACE__DELETE_ANY',
  /** Allows reading any workspace across the platform. */
  WORKSPACE__READ_ANY: 'WORKSPACE__READ_ANY',
  /** Allows updating any workspace across the platform. */
  WORKSPACE__UPDATE_ANY: 'WORKSPACE__UPDATE_ANY'
} as const;

export type UserPermission = typeof UserPermission[keyof typeof UserPermission];
/** Platform-level roles assignable to user accounts. */
export const UserRole = {
  /** Platform administrator role with full user, session, workspace, and system-account management privileges. */
  ADMIN: 'ADMIN',
  /** Standard authenticated user role permitted to manage own account and create workspaces. */
  USER: 'USER'
} as const;

export type UserRole = typeof UserRole[keyof typeof UserRole];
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
  CREATED_AT: 'CREATED_AT',
  /** Order workspace api keys by unique identifier. */
  ID: 'ID',
  /** Order workspace api keys by `last_modified_at`. */
  LAST_MODIFIED_AT: 'LAST_MODIFIED_AT',
  /** Order workspace api keys by `last_used_at`. */
  LAST_USED_AT: 'LAST_USED_AT',
  /** Order workspace api keys by `revoked_at`. */
  REVOKED_AT: 'REVOKED_AT'
} as const;

export type WorkspaceApiKeyOrderField = typeof WorkspaceApiKeyOrderField[keyof typeof WorkspaceApiKeyOrderField];
/** Workspace permissions that can be scoped onto a workspace API key. */
export const WorkspaceApiKeyPermission = {
  /** Grants the `agent-skill:read` permission. */
  AGENT_SKILL__READ: 'AGENT_SKILL__READ',
  /** Grants the `agent-skill:write` permission. */
  AGENT_SKILL__WRITE: 'AGENT_SKILL__WRITE',
  /** Grants the `comment:read` permission. */
  COMMENT__READ: 'COMMENT__READ',
  /** Grants the `comment:write` permission. */
  COMMENT__WRITE: 'COMMENT__WRITE',
  /** Grants the `cycle:read` permission. */
  CYCLE__READ: 'CYCLE__READ',
  /** Grants the `issue-history:read` permission. */
  ISSUE_HISTORY__READ: 'ISSUE_HISTORY__READ',
  /** Grants the `issue-label:read` permission. */
  ISSUE_LABEL__READ: 'ISSUE_LABEL__READ',
  /** Grants the `issue-label:write` permission. */
  ISSUE_LABEL__WRITE: 'ISSUE_LABEL__WRITE',
  /** Grants the `issue-status:read` permission. */
  ISSUE_STATUS__READ: 'ISSUE_STATUS__READ',
  /** Grants the `issue:manage` permission. */
  ISSUE__MANAGE: 'ISSUE__MANAGE',
  /** Grants the `issue:read` permission. */
  ISSUE__READ: 'ISSUE__READ',
  /** Grants the `issue:write` permission. */
  ISSUE__WRITE: 'ISSUE__WRITE',
  /** Grants the `project-history:read` permission. */
  PROJECT_HISTORY__READ: 'PROJECT_HISTORY__READ',
  /** Grants the `project-label:read` permission. */
  PROJECT_LABEL__READ: 'PROJECT_LABEL__READ',
  /** Grants the `project-label:write` permission. */
  PROJECT_LABEL__WRITE: 'PROJECT_LABEL__WRITE',
  /** Grants the `project-status:read` permission. */
  PROJECT_STATUS__READ: 'PROJECT_STATUS__READ',
  /** Grants the `project:manage` permission. */
  PROJECT__MANAGE: 'PROJECT__MANAGE',
  /** Grants the `project:read` permission. */
  PROJECT__READ: 'PROJECT__READ',
  /** Grants the `project:write` permission. */
  PROJECT__WRITE: 'PROJECT__WRITE',
  /** Allows listing and reading workspace-scoped API keys. */
  WORKSPACE_API_KEY__READ: 'WORKSPACE_API_KEY__READ',
  /** Allows creating, updating, and revoking workspace-scoped API keys. */
  WORKSPACE_API_KEY__WRITE: 'WORKSPACE_API_KEY__WRITE',
  /** Grants the `workspace-file:read` permission. */
  WORKSPACE_FILE__READ: 'WORKSPACE_FILE__READ',
  /** Grants the `workspace-file:write` permission. */
  WORKSPACE_FILE__WRITE: 'WORKSPACE_FILE__WRITE',
  /** Allows creating and canceling workspace member invitations. */
  WORKSPACE_MEMBER__INVITE: 'WORKSPACE_MEMBER__INVITE',
  /** Allows listing and reading members in the current workspace. */
  WORKSPACE_MEMBER__READ: 'WORKSPACE_MEMBER__READ',
  /** Allows granting and revoking explicit workspace permissions on members. */
  WORKSPACE_MEMBER__SET_PERMISSIONS: 'WORKSPACE_MEMBER__SET_PERMISSIONS',
  /** Allows assigning and modifying workspace roles on members. */
  WORKSPACE_MEMBER__SET_ROLES: 'WORKSPACE_MEMBER__SET_ROLES',
  /** Allows adding, updating, and removing members in the current workspace. */
  WORKSPACE_MEMBER__WRITE: 'WORKSPACE_MEMBER__WRITE',
  /** Allows reading service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__READ: 'WORKSPACE_SERVICE_ACCOUNT__READ',
  /** Allows creating, updating, and deleting service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__WRITE: 'WORKSPACE_SERVICE_ACCOUNT__WRITE',
  /** Allows permanently deleting the current workspace. */
  WORKSPACE__DELETE: 'WORKSPACE__DELETE',
  /** Allows reading the current workspace's profile and metadata. */
  WORKSPACE__READ: 'WORKSPACE__READ',
  /** Allows updating the current workspace's settings and configuration. */
  WORKSPACE__UPDATE: 'WORKSPACE__UPDATE'
} as const;

export type WorkspaceApiKeyPermission = typeof WorkspaceApiKeyPermission[keyof typeof WorkspaceApiKeyPermission];
/** Lifecycle state of an email invitation to join a workspace. */
export const WorkspaceInvitationStatus = {
  /** Invitation has been accepted by the invitee and converted into a workspace membership. */
  ACCEPTED: 'ACCEPTED',
  /** Invitation was revoked before being accepted or rejected. */
  CANCELED: 'CANCELED',
  /** Invitation is awaiting a response from the invitee. */
  PENDING: 'PENDING',
  /** Invitation was declined by the invitee. */
  REJECTED: 'REJECTED'
} as const;

export type WorkspaceInvitationStatus = typeof WorkspaceInvitationStatus[keyof typeof WorkspaceInvitationStatus];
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
  CREATED_AT: 'CREATED_AT',
  /** Order workspace members by unique identifier. */
  ID: 'ID'
} as const;

export type WorkspaceMemberOrderField = typeof WorkspaceMemberOrderField[keyof typeof WorkspaceMemberOrderField];
/** Whether a workspace member identity is active or administratively disabled. */
export const WorkspaceMemberStatus = {
  /** Member is active and can access workspace resources according to assigned roles and permissions. */
  ACTIVE: 'ACTIVE',
  /** Member is suspended from accessing the workspace while preserving historical audit attribution. */
  DISABLED: 'DISABLED'
} as const;

export type WorkspaceMemberStatus = typeof WorkspaceMemberStatus[keyof typeof WorkspaceMemberStatus];
/** Kind of principal represented by a workspace member record. */
export const WorkspaceMemberType = {
  /** Non-interactive workspace automation identity authenticated via workspace API keys. */
  SERVICE_ACCOUNT: 'SERVICE_ACCOUNT',
  /** Interactive human membership linked to a platform `User` account. */
  USER: 'USER'
} as const;

export type WorkspaceMemberType = typeof WorkspaceMemberType[keyof typeof WorkspaceMemberType];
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
  CREATED_AT: 'CREATED_AT',
  /** Order workspaces by unique identifier. */
  ID: 'ID'
} as const;

export type WorkspaceOrderField = typeof WorkspaceOrderField[keyof typeof WorkspaceOrderField];
/** Workspace-scoped permissions that can be granted to workspace members via roles or explicit overrides. */
export const WorkspacePermission = {
  /** Grants the `agent-skill:read` permission. */
  AGENT_SKILL__READ: 'AGENT_SKILL__READ',
  /** Grants the `agent-skill:write` permission. */
  AGENT_SKILL__WRITE: 'AGENT_SKILL__WRITE',
  /** Grants the `comment:read` permission. */
  COMMENT__READ: 'COMMENT__READ',
  /** Grants the `comment:write` permission. */
  COMMENT__WRITE: 'COMMENT__WRITE',
  /** Grants the `cycle:read` permission. */
  CYCLE__READ: 'CYCLE__READ',
  /** Grants the `issue-history:read` permission. */
  ISSUE_HISTORY__READ: 'ISSUE_HISTORY__READ',
  /** Grants the `issue-label:read` permission. */
  ISSUE_LABEL__READ: 'ISSUE_LABEL__READ',
  /** Grants the `issue-label:write` permission. */
  ISSUE_LABEL__WRITE: 'ISSUE_LABEL__WRITE',
  /** Grants the `issue-status:read` permission. */
  ISSUE_STATUS__READ: 'ISSUE_STATUS__READ',
  /** Grants the `issue:manage` permission. */
  ISSUE__MANAGE: 'ISSUE__MANAGE',
  /** Grants the `issue:read` permission. */
  ISSUE__READ: 'ISSUE__READ',
  /** Grants the `issue:write` permission. */
  ISSUE__WRITE: 'ISSUE__WRITE',
  /** Grants the `project-history:read` permission. */
  PROJECT_HISTORY__READ: 'PROJECT_HISTORY__READ',
  /** Grants the `project-label:read` permission. */
  PROJECT_LABEL__READ: 'PROJECT_LABEL__READ',
  /** Grants the `project-label:write` permission. */
  PROJECT_LABEL__WRITE: 'PROJECT_LABEL__WRITE',
  /** Grants the `project-status:read` permission. */
  PROJECT_STATUS__READ: 'PROJECT_STATUS__READ',
  /** Grants the `project:manage` permission. */
  PROJECT__MANAGE: 'PROJECT__MANAGE',
  /** Grants the `project:read` permission. */
  PROJECT__READ: 'PROJECT__READ',
  /** Grants the `project:write` permission. */
  PROJECT__WRITE: 'PROJECT__WRITE',
  /** Allows listing and reading workspace-scoped API keys. */
  WORKSPACE_API_KEY__READ: 'WORKSPACE_API_KEY__READ',
  /** Allows creating, updating, and revoking workspace-scoped API keys. */
  WORKSPACE_API_KEY__WRITE: 'WORKSPACE_API_KEY__WRITE',
  /** Grants the `workspace-file:read` permission. */
  WORKSPACE_FILE__READ: 'WORKSPACE_FILE__READ',
  /** Grants the `workspace-file:write` permission. */
  WORKSPACE_FILE__WRITE: 'WORKSPACE_FILE__WRITE',
  /** Allows creating and canceling workspace member invitations. */
  WORKSPACE_MEMBER__INVITE: 'WORKSPACE_MEMBER__INVITE',
  /** Allows listing and reading members in the current workspace. */
  WORKSPACE_MEMBER__READ: 'WORKSPACE_MEMBER__READ',
  /** Allows granting and revoking explicit workspace permissions on members. */
  WORKSPACE_MEMBER__SET_PERMISSIONS: 'WORKSPACE_MEMBER__SET_PERMISSIONS',
  /** Allows assigning and modifying workspace roles on members. */
  WORKSPACE_MEMBER__SET_ROLES: 'WORKSPACE_MEMBER__SET_ROLES',
  /** Allows adding, updating, and removing members in the current workspace. */
  WORKSPACE_MEMBER__WRITE: 'WORKSPACE_MEMBER__WRITE',
  /** Allows reading service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__READ: 'WORKSPACE_SERVICE_ACCOUNT__READ',
  /** Allows creating, updating, and deleting service-account members in the current workspace. */
  WORKSPACE_SERVICE_ACCOUNT__WRITE: 'WORKSPACE_SERVICE_ACCOUNT__WRITE',
  /** Allows permanently deleting the current workspace. */
  WORKSPACE__DELETE: 'WORKSPACE__DELETE',
  /** Allows reading the current workspace's profile and metadata. */
  WORKSPACE__READ: 'WORKSPACE__READ',
  /** Allows updating the current workspace's settings and configuration. */
  WORKSPACE__UPDATE: 'WORKSPACE__UPDATE'
} as const;

export type WorkspacePermission = typeof WorkspacePermission[keyof typeof WorkspacePermission];
/** Workspace-scoped roles assignable to workspace members and invitations. */
export const WorkspaceRole = {
  /** Workspace administrator role permitted to update workspace settings and manage members, invitations, and service accounts. */
  ADMIN: 'ADMIN',
  /** Standard workspace member role permitted to collaborate within the workspace. */
  MEMBER: 'MEMBER',
  /** Workspace owner role with full control over the workspace, including deletion, members, service accounts, and API keys. */
  OWNER: 'OWNER'
} as const;

export type WorkspaceRole = typeof WorkspaceRole[keyof typeof WorkspaceRole];
export type SystemApiKeysQueryVariables = Exact<{
  first?: number | null | undefined;
  last?: number | null | undefined;
  after?: string | null | undefined;
  before?: string | null | undefined;
  query?: string | null | undefined;
  filter?: unknown;
  orderBy?: SystemApiKeyOrder | null | undefined;
}>;


export type SystemApiKeysQuery = { systemApiKeys: { edges: Array<{ node: { id: string, name: string, revokedAt: string | null, permissions: Array<SystemApiKeyPermission>, prefix: string | null, start: string | null, createdAt: string, lastUsedAt: string | null, expiresAt: string | null, systemAccount: { __typename: 'SystemAccount', id: string, name: string } | null } }>, pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null } } };

export type ManagedSystemAccountsQueryVariables = Exact<{
  first?: number | null | undefined;
  last?: number | null | undefined;
  after?: string | null | undefined;
  before?: string | null | undefined;
  query?: string | null | undefined;
  filter?: unknown;
  orderBy?: SystemAccountOrder | null | undefined;
}>;


export type ManagedSystemAccountsQuery = { systemAccounts: { edges: Array<{ node: { id: string, name: string, enabled: boolean, permissions: Array<SystemAccountPermission>, createdAt: string } }>, pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null } } };

export type GetAdminUserNeighborsQueryVariables = Exact<{
  cursor: string;
  query?: string | null | undefined;
  filter?: unknown;
  orderBy?: UserOrder | null | undefined;
}>;


export type GetAdminUserNeighborsQuery = { previous: { edges: Array<{ cursor: string, node: { id: string } }> }, next: { edges: Array<{ cursor: string, node: { id: string } }> } };

export type GetUserFromUserRouteQueryVariables = Exact<{
  id: string | number;
  sessionsAfter?: string | null | undefined;
  includeSessions?: boolean;
  includeRoles?: boolean;
  includePermissions?: boolean;
}>;


export type GetUserFromUserRouteQuery = { user: { id: string, name: string, email: string, emailVerified: boolean, image: string | null, roles: Array<UserRole>, permissions: Array<UserPermission>, banned: boolean, banReason: string | null, banExpiresAt: string | null, createdAt: string, updatedAt: string, sessions?: { pageInfo: { hasNextPage: boolean, endCursor: string | null }, edges: Array<{ node: { id: string, expiresAt: string, ipAddress: string | null, userAgent: string | null, createdAt: string } }> } } | null, userRoles?: Array<{ role: UserRole, grantable: boolean }>, userPermissions?: Array<{ permission: UserPermission, grantable: boolean }> };

export type UpdateManagedUserFromUserRouteMutationVariables = Exact<{
  id: string | number;
  input: UpdateUserInput;
}>;


export type UpdateManagedUserFromUserRouteMutation = { updateUser: { id: string } };

export type SetUserPermissionsFromUserRouteMutationVariables = Exact<{
  id: string | number;
  input: SetUserPermissionsInput;
}>;


export type SetUserPermissionsFromUserRouteMutation = { setUserPermissions: { id: string } };

export type SetUserRolesFromUserRouteMutationVariables = Exact<{
  id: string | number;
  input: SetUserRolesInput;
}>;


export type SetUserRolesFromUserRouteMutation = { setUserRoles: { id: string } };

export type BanUserFromUserRouteMutationVariables = Exact<{
  id: string | number;
  input?: BanUserInput | null | undefined;
}>;


export type BanUserFromUserRouteMutation = { banUser: { id: string } };

export type UnbanUserFromUserRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type UnbanUserFromUserRouteMutation = { unbanUser: { id: string } };

export type SetUserPasswordFromUserRouteMutationVariables = Exact<{
  id: string | number;
  input: SetUserPasswordInput;
}>;


export type SetUserPasswordFromUserRouteMutation = { setUserPassword: boolean };

export type RevokeUserSessionFromUserRouteMutationVariables = Exact<{
  userId: string | number;
  id: string | number;
}>;


export type RevokeUserSessionFromUserRouteMutation = { revokeSession: boolean };

export type RevokeUserSessionsFromUserRouteMutationVariables = Exact<{
  userId: string | number;
}>;


export type RevokeUserSessionsFromUserRouteMutation = { revokeUserSessions: boolean };

export type DeleteUserFromUserRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteUserFromUserRouteMutation = { deleteUser: { id: string } };

export type ImpersonateUserFromUserRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type ImpersonateUserFromUserRouteMutation = { impersonateUser: { id: string } };

export type CreateUserFromCreateUserRouteMutationVariables = Exact<{
  input: CreateUserInput;
}>;


export type CreateUserFromCreateUserRouteMutation = { createUser: { id: string } };

export type GetUsersFromUsersRouteQueryVariables = Exact<{
  first?: number | null | undefined;
  last?: number | null | undefined;
  after?: string | null | undefined;
  before?: string | null | undefined;
  filter?: unknown;
  query?: string | null | undefined;
  orderBy?: UserOrder | null | undefined;
}>;


export type GetUsersFromUsersRouteQuery = { users: { edges: Array<{ node: { id: string, name: string, email: string, emailVerified: boolean, banned: boolean, createdAt: string } }>, pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null } } };

export type SignOutFromSidebarUserMutationVariables = Exact<{ [key: string]: never; }>;


export type SignOutFromSidebarUserMutation = { signOut: boolean };

export type GetWorkspacesFromWorkspaceSwitcherQueryVariables = Exact<{
  first?: number | null | undefined;
  after?: string | null | undefined;
  before?: string | null | undefined;
  query?: string | null | undefined;
  orderBy?: WorkspaceOrder | null | undefined;
}>;


export type GetWorkspacesFromWorkspaceSwitcherQuery = { currentUser: { workspaces: { edges: Array<{ node: { id: string, slug: string, name: string } }>, pageInfo: { hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null } } } | null };

export type GetCurrentUserFromAuthenticatedRouteQueryVariables = Exact<{ [key: string]: never; }>;


export type GetCurrentUserFromAuthenticatedRouteQuery = { currentUser: { id: string, name: string, email: string, language: string, timezone: string, updatedAt: string, permissions: Array<UserPermission> } | null, currentSession: { createdAt: string, impersonatedById: string | null } | null, currentAbilityRules: Array<{ actions: Array<string>, subjects: Array<string>, fields: Array<string> | null, conditions: Record<string, unknown> | null, inverted: boolean, reason: string | null }> };

export type StopImpersonatingFromAuthenticatedRouteMutationVariables = Exact<{ [key: string]: never; }>;


export type StopImpersonatingFromAuthenticatedRouteMutation = { stopImpersonating: { id: string } | null };

export type OauthConsentWorkspacesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type OauthConsentWorkspacesQuery = { oauthScopes: Array<{ scope: OAuthScope, value: string }>, currentUser: { workspaces: { edges: Array<{ node: { id: string, name: string, slug: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } | null };

export type GetUserApiKeyDetailsQueryVariables = Exact<{
  id: string | number;
}>;


export type GetUserApiKeyDetailsQuery = { userApiKeyPermissions: Array<{ permission: UserApiKeyPermission, grantable: boolean, default: boolean }>, currentUser: { apiKey: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<UserApiKeyPermission>, createdAt: string, updatedAt: string, lastUsedAt: string | null, expiresAt: string | null } | null } | null };

export type GetUserApiKeyNeighborsQueryVariables = Exact<{
  cursor: string;
  filter?: unknown;
  orderBy?: UserApiKeyOrder | null | undefined;
  query?: string | null | undefined;
}>;


export type GetUserApiKeyNeighborsQuery = { currentUser: { id: string, previous: { edges: Array<{ cursor: string, node: { id: string } }> }, next: { edges: Array<{ cursor: string, node: { id: string } }> } } | null };

export type CreateUserApiKeyMutationVariables = Exact<{
  input: CreateUserApiKeyInput;
}>;


export type CreateUserApiKeyMutation = { createUserApiKey: { apiKey: string, entity: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<UserApiKeyPermission>, createdAt: string, lastUsedAt: string | null, expiresAt: string | null } } };

export type GetUserApiKeyOptionsQueryVariables = Exact<{ [key: string]: never; }>;


export type GetUserApiKeyOptionsQuery = { userApiKeyPermissions: Array<{ permission: UserApiKeyPermission, grantable: boolean, default: boolean }> };

export type GetUserApiKeysQueryVariables = Exact<{
  after?: string | null | undefined;
  before?: string | null | undefined;
  first?: number | null | undefined;
  last?: number | null | undefined;
  filter?: unknown;
  orderBy?: UserApiKeyOrder | null | undefined;
  query?: string | null | undefined;
}>;


export type GetUserApiKeysQuery = { currentUser: { apiKeys: { edges: Array<{ node: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<UserApiKeyPermission>, createdAt: string, lastUsedAt: string | null, expiresAt: string | null } }>, pageInfo: { endCursor: string | null, hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null } } } | null };

export type UpdateUserFromUserRouteMutationVariables = Exact<{
  input: AuthUpdateUserInput;
}>;


export type UpdateUserFromUserRouteMutation = { updateCurrentUser: boolean };

export type ChangeEmailFromUserRouteMutationVariables = Exact<{
  input: AuthChangeEmailInput;
}>;


export type ChangeEmailFromUserRouteMutation = { changeCurrentUserEmail: boolean };

export type ChangePasswordFromUserSecurityMutationVariables = Exact<{
  input: AuthChangePasswordInput;
}>;


export type ChangePasswordFromUserSecurityMutation = { changeCurrentUserPassword: { token: string | null } };

export type GetSessionsFromUserSecurityQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type GetSessionsFromUserSecurityQuery = { currentUser: { id: string, sessions: { pageInfo: { hasNextPage: boolean, endCursor: string | null }, edges: Array<{ node: { id: string, current: boolean, expiresAt: string, ipAddress: string | null, userAgent: string | null, createdAt: string } }> } } | null };

export type RevokeSessionFromUserSecurityMutationVariables = Exact<{
  id: string | number;
}>;


export type RevokeSessionFromUserSecurityMutation = { revokeCurrentUserSession: boolean };

export type RevokeOtherSessionsFromUserSecurityMutationVariables = Exact<{ [key: string]: never; }>;


export type RevokeOtherSessionsFromUserSecurityMutation = { revokeCurrentUserOtherSessions: boolean };

export type GetAccountsFromUserSecurityQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type GetAccountsFromUserSecurityQuery = { currentUser: { id: string, accounts: { pageInfo: { hasNextPage: boolean, endCursor: string | null }, edges: Array<{ node: { id: string, accountId: string, providerId: string, scopes: Array<string>, createdAt: string } }> } } | null };

export type GetSocialProvidersFromUserSecurityQueryVariables = Exact<{ [key: string]: never; }>;


export type GetSocialProvidersFromUserSecurityQuery = { socialProviders: Array<{ id: string, name: string }> };

export type UnlinkAccountFromUserSecurityMutationVariables = Exact<{
  id: string | number;
}>;


export type UnlinkAccountFromUserSecurityMutation = { unlinkCurrentUserAccount: boolean };

export type LinkAccountFromUserSecurityMutationVariables = Exact<{
  input: AuthLinkSocialAccountInput;
}>;


export type LinkAccountFromUserSecurityMutation = { linkCurrentUserAccount: { url: string, redirect: boolean } };

export type DeleteUserFromUserSecurityMutationVariables = Exact<{
  input?: AuthDeleteUserInput | null | undefined;
}>;


export type DeleteUserFromUserSecurityMutation = { deleteCurrentUser: { success: boolean, message: string } };

export type CreateWorkspaceFromCreateWorkspaceRouteMutationVariables = Exact<{
  input: CreateWorkspaceInput;
}>;


export type CreateWorkspaceFromCreateWorkspaceRouteMutation = { createWorkspace: { id: string } };

export type CreatedWorkspaceSlugQueryVariables = Exact<{
  id: string | number;
}>;


export type CreatedWorkspaceSlugQuery = { workspace: { id: string, slug: string } | null };

export type GetWorkspacesFromUserWorkspacesRouteQueryVariables = Exact<{
  after?: string | null | undefined;
  before?: string | null | undefined;
  first?: number | null | undefined;
  last?: number | null | undefined;
  orderBy?: WorkspaceOrder | null | undefined;
  query?: string | null | undefined;
  filter?: unknown;
  invitationFirst?: number | null | undefined;
  invitationLast?: number | null | undefined;
  invitationAfter?: string | null | undefined;
  invitationBefore?: string | null | undefined;
}>;


export type GetWorkspacesFromUserWorkspacesRouteQuery = { currentUser: { workspaces: { edges: Array<{ node: { id: string, slug: string, name: string, createdAt: string, updatedAt: string } }>, pageInfo: { endCursor: string | null, hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null } }, invitations: { edges: Array<{ node: { workspaceId: string, id: string, roles: Array<WorkspaceRole>, expiresAt: string, workspace: { id: string, name: string } } }>, pageInfo: { endCursor: string | null, startCursor: string | null, hasNextPage: boolean, hasPreviousPage: boolean } } } | null };

export type AcceptWorkspaceInvitationFromUserWorkspacesRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type AcceptWorkspaceInvitationFromUserWorkspacesRouteMutation = { acceptWorkspaceInvitation: { id: string } };

export type RejectWorkspaceInvitationFromUserWorkspacesRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type RejectWorkspaceInvitationFromUserWorkspacesRouteMutation = { rejectWorkspaceInvitation: { id: string } };

export type WorkspaceAgentSkillsListQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type WorkspaceAgentSkillsListQuery = { agentSkills: { edges: Array<{ node: { id: string, name: string, title: string, description: string, instructions: string, member: { id: string } | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type CreateWorkspaceAgentSkillMutationVariables = Exact<{
  input: CreateAgentSkillInput;
}>;


export type CreateWorkspaceAgentSkillMutation = { createAgentSkill: { id: string } };

export type UpdateWorkspaceAgentSkillMutationVariables = Exact<{
  id: string | number;
  input: UpdateAgentSkillInput;
}>;


export type UpdateWorkspaceAgentSkillMutation = { updateAgentSkill: { id: string } };

export type DeleteWorkspaceAgentSkillMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteWorkspaceAgentSkillMutation = { deleteAgentSkill: string };

export type WorkspaceAgentConversationsQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type WorkspaceAgentConversationsQuery = { agentConversations: { edges: Array<{ node: { id: string, title: string | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type CreateAgentConversationMutationVariables = Exact<{ [key: string]: never; }>;


export type CreateAgentConversationMutation = { createAgentConversation: { id: string } };

export type AgentConversationHistoryQueryVariables = Exact<{
  id: string | number;
  before?: string | null | undefined;
}>;


export type AgentConversationHistoryQuery = { agentConversation: { id: string, messages: { edges: Array<{ node: { id: string, role: string, parts: Array<Record<string, unknown>> } }>, pageInfo: { startCursor: string | null, hasPreviousPage: boolean } } } | null };

export type GetWorkspaceApiKeyDetailsQueryVariables = Exact<{
  id: string | number;
}>;


export type GetWorkspaceApiKeyDetailsQuery = { workspaceApiKeyPermissions: Array<{ permission: WorkspaceApiKeyPermission, grantable: boolean, default: boolean }>, selectedWorkspace: { apiKey: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<WorkspaceApiKeyPermission>, createdAt: string, updatedAt: string, lastUsedAt: string | null, expiresAt: string | null, member: { __typename: 'WorkspaceMember', id: string, name: string } | null } | null } | null };

export type GetWorkspaceApiKeyNeighborsQueryVariables = Exact<{
  cursor: string;
  filter?: unknown;
  orderBy?: WorkspaceApiKeyOrder | null | undefined;
  query?: string | null | undefined;
}>;


export type GetWorkspaceApiKeyNeighborsQuery = { selectedWorkspace: { id: string } | null, previous: { edges: Array<{ cursor: string, node: { id: string } }> }, next: { edges: Array<{ cursor: string, node: { id: string } }> } };

export type CreateWorkspaceApiKeyMutationVariables = Exact<{
  input: CreateWorkspaceApiKeyInput;
}>;


export type CreateWorkspaceApiKeyMutation = { createWorkspaceApiKey: { apiKey: string, entity: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<WorkspaceApiKeyPermission>, createdAt: string, lastUsedAt: string | null, expiresAt: string | null } } };

export type GetWorkspaceApiKeyOptionsQueryVariables = Exact<{
  includeWorkspaceMembers?: boolean;
  after?: string | null | undefined;
  memberFilter?: unknown;
}>;


export type GetWorkspaceApiKeyOptionsQuery = { selectedWorkspace?: { members: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { endCursor: string | null, hasNextPage: boolean } } } | null, workspaceApiKeyPermissions: Array<{ permission: WorkspaceApiKeyPermission, grantable: boolean, default: boolean }> };

export type GetWorkspaceApiKeysQueryVariables = Exact<{
  after?: string | null | undefined;
  before?: string | null | undefined;
  first?: number | null | undefined;
  last?: number | null | undefined;
  filter?: unknown;
  orderBy?: WorkspaceApiKeyOrder | null | undefined;
  query?: string | null | undefined;
}>;


export type GetWorkspaceApiKeysQuery = { workspaceApiKeys: { edges: Array<{ node: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<WorkspaceApiKeyPermission>, createdAt: string, lastUsedAt: string | null, expiresAt: string | null, member: { __typename: 'WorkspaceMember', id: string, name: string, type: WorkspaceMemberType, workspaceId: string } | null } }>, pageInfo: { endCursor: string | null, hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null } } };

export type CreateWorkspaceFileMutationVariables = Exact<{
  input: CreateWorkspaceFileInput;
}>;


export type CreateWorkspaceFileMutation = { createWorkspaceFile: { id: string } };

export type FileImportStatusQueryVariables = Exact<{
  id: string | number;
}>;


export type FileImportStatusQuery = { currentWorkspace: { id: string, file: { status: FileStatus, url: string | null } | null } | null };

export type EnableCyclesMutationVariables = Exact<{
  input: EnableCyclesInput;
}>;


export type EnableCyclesMutation = { enableCycles: { id: string } };

export type CycleIssuesQueryVariables = Exact<{
  filter: unknown;
  completed: unknown;
  after?: string | null | undefined;
}>;


export type CycleIssuesQuery = { issues: { edges: Array<{ node: { id: string, number: number, title: string, estimate: number | null, status: { id: string, name: string, type: IssueStatusType } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } }, total: { count: number, precision: CountPrecision }, completed: { count: number, precision: CountPrecision } };

export type WorkspaceCyclesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type WorkspaceCyclesQuery = { cycles: { edges: Array<{ node: { id: string, number: number, startDate: string, endDate: string, closedAt: string | null } }>, pageInfo: { endCursor: string | null, hasNextPage: boolean } } };

export type WorkspaceFilesQueryVariables = Exact<{
  after?: string | null | undefined;
  filter?: unknown;
}>;


export type WorkspaceFilesQuery = { currentWorkspace: { id: string, files: { edges: Array<{ node: { id: string, filename: string, url: string | null, mimeType: string | null, size: number | null, alt: string | null, used: boolean } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } | null };

export type UpdateWorkspaceFileMutationVariables = Exact<{
  id: string | number;
  input: UpdateWorkspaceFileInput;
}>;


export type UpdateWorkspaceFileMutation = { updateWorkspaceFile: { id: string } };

export type DeleteWorkspaceFileMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteWorkspaceFileMutation = { deleteWorkspaceFile: string };

export type ActiveWorkspaceMembersQueryVariables = Exact<{
  after?: string | null | undefined;
  filter?: unknown;
}>;


export type ActiveWorkspaceMembersQuery = { selectedWorkspace: { id: string, members: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } | null };

export type CreateFormCustomFieldsQueryVariables = Exact<{
  ownerType: CustomFieldOwnerType;
  first: number;
  after?: string | null | undefined;
}>;


export type CreateFormCustomFieldsQuery = { customFieldDefinitions: { edges: Array<{ node: { id: string, name: string, description: string | null, type: CustomFieldType, validations: Record<string, unknown>, readRoles: Array<WorkspaceRole> | null, writeRoles: Array<WorkspaceRole> | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type WorkspaceIssueStatusesForSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type WorkspaceIssueStatusesForSettingsQuery = { selectedWorkspace: { id: string, issueStatuses: { edges: Array<{ node: { id: string, name: string, color: string, description: string | null, type: IssueStatusType } }> } } | null };

export type CreateIssueStatusMutationVariables = Exact<{
  input: CreateIssueStatusInput;
}>;


export type CreateIssueStatusMutation = { createIssueStatus: { id: string } };

export type UpdateIssueStatusMutationVariables = Exact<{
  id: string | number;
  input: UpdateIssueStatusInput;
}>;


export type UpdateIssueStatusMutation = { updateIssueStatus: { id: string } };

export type MoveIssueStatusMutationVariables = Exact<{
  id: string | number;
  input: MoveIssueStatusInput;
}>;


export type MoveIssueStatusMutation = { moveIssueStatus: { id: string } };

export type IssueCommentsQueryVariables = Exact<{
  issueId: string | number;
  after?: string | null | undefined;
  showFiles: boolean;
}>;


export type IssueCommentsQuery = { issue: { id: string, comments: { edges: Array<{ node: { id: string, body: string, createdAt: string, createdBy: { id: string, name: string } | null, bodyFiles?: { edges: Array<{ node: { id: string, filename: string, url: string | null } }> } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } };

export type PostIssueCommentMutationVariables = Exact<{
  input: CreateCommentInput;
}>;


export type PostIssueCommentMutation = { createComment: { id: string } };

export type EditIssueCommentMutationVariables = Exact<{
  id: string | number;
  input: UpdateCommentInput;
}>;


export type EditIssueCommentMutation = { updateComment: { id: string } };

export type RemoveIssueCommentMutationVariables = Exact<{
  id: string | number;
}>;


export type RemoveIssueCommentMutation = { deleteComment: string };

export type IssueDescriptionFilesQueryVariables = Exact<{
  issueId: string | number;
  after?: string | null | undefined;
}>;


export type IssueDescriptionFilesQuery = { issue: { id: string, descriptionFiles: { edges: Array<{ node: { id: string, filename: string, url: string | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } };

export type AssignedIssueLabelsQueryVariables = Exact<{
  issueId: string | number;
}>;


export type AssignedIssueLabelsQuery = { issue: { id: string, labels: { edges: Array<{ node: { id: string, name: string, color: string } }> } } };

export type IssueLabelChoicesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type IssueLabelChoicesQuery = { labels: { edges: Array<{ node: { id: string, name: string, color: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type AssignIssueLabelsMutationVariables = Exact<{
  id: string | number;
  input: UpdateIssueInput;
}>;


export type AssignIssueLabelsMutation = { updateIssue: { id: string } };

export type IssueRelationTargetChoicesQueryVariables = Exact<{
  after?: string | null | undefined;
  query?: string | null | undefined;
}>;


export type IssueRelationTargetChoicesQuery = { issues: { edges: Array<{ node: { id: string, number: number, title: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type CreateIssueRelationMutationVariables = Exact<{
  input: CreateIssueRelationInput;
}>;


export type CreateIssueRelationMutation = { createIssueRelation: { id: string } };

export type UpdateIssueRelationMutationVariables = Exact<{
  id: string | number;
  input: UpdateIssueRelationInput;
}>;


export type UpdateIssueRelationMutation = { updateIssueRelation: { id: string } };

export type IssueRelationsQueryVariables = Exact<{
  issueId: string | number;
  after?: string | null | undefined;
  inverseAfter?: string | null | undefined;
}>;


export type IssueRelationsQuery = { issue: { id: string, relations: { edges: Array<{ node: { id: string, type: IssueRelationType, relatedIssue: { id: string, number: number, title: string, status: { id: string, name: string, type: IssueStatusType } } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } }, inverseRelations: { edges: Array<{ node: { id: string, type: IssueRelationType, issue: { id: string, number: number, title: string, status: { id: string, name: string, type: IssueStatusType } } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } };

export type DeleteIssueRelationMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteIssueRelationMutation = { deleteIssueRelation: string };

export type IssueSubIssuesQueryVariables = Exact<{
  issueId: string | number;
  after?: string | null | undefined;
}>;


export type IssueSubIssuesQuery = { issue: { id: string, summaryChildren: { edges: Array<{ node: { id: string, status: { type: IssueStatusType } } }> }, children: { edges: Array<{ node: { id: string, number: number, title: string, status: { id: string, name: string, type: IssueStatusType } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } };

export type UnlinkSubIssueMutationVariables = Exact<{
  id: string | number;
  input: UpdateIssueInput;
}>;


export type UnlinkSubIssueMutation = { updateIssue: { id: string } };

export type MoveSubIssueMutationVariables = Exact<{
  id: string | number;
  input: MoveIssueInput;
}>;


export type MoveSubIssueMutation = { moveSubIssue: { id: string } };

export type SubIssueWorkspaceIssueStatusesQueryVariables = Exact<{ [key: string]: never; }>;


export type SubIssueWorkspaceIssueStatusesQuery = { selectedWorkspace: { id: string, issueStatuses: { edges: Array<{ node: { id: string, type: IssueStatusType, name: string } }> } } | null };

export type CreateSubIssueMutationVariables = Exact<{
  input: CreateIssueInput;
}>;


export type CreateSubIssueMutation = { createIssue: { id: string } };

export type IssueDetailsQueryVariables = Exact<{
  id: string | number;
  withCycles: boolean;
  duplicateFilter?: unknown;
}>;


export type IssueDetailsQuery = { issue: { id: string, title: string, number: number, description: string | null, archivedAt: string | null, trashedAt: string | null, dueDate: string | null, estimate: number | null, startedAt: string | null, completedAt: string | null, canceledAt: string | null, triageSnoozedUntil: string | null, cycle?: { id: string, number: number } | null, parent: { id: string, number: number, title: string } | null, duplicateRelations: { edges: Array<{ node: { id: string, relatedIssue: { id: string, number: number, title: string } } }> }, assignee: { id: string, name: string } | null, status: { id: string, name: string, type: IssueStatusType } } };

export type IssueFilterMembersQueryVariables = Exact<{
  after?: string | null | undefined;
  filter?: unknown;
}>;


export type IssueFilterMembersQuery = { selectedWorkspace: { id: string, members: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } | null };

export type IssueFilterProjectsQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type IssueFilterProjectsQuery = { projects: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type IssueFilterLabelsQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type IssueFilterLabelsQuery = { labels: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type IssueParentChoicesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type IssueParentChoicesQuery = { issues: { edges: Array<{ node: { id: string, number: number, title: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type IssueWorkspaceIssueStatusesQueryVariables = Exact<{ [key: string]: never; }>;


export type IssueWorkspaceIssueStatusesQuery = { selectedWorkspace: { id: string, issueStatuses: { edges: Array<{ node: { id: string, type: IssueStatusType, name: string } }> } } | null };

export type WorkspaceIssueListQueryVariables = Exact<{
  after?: string | null | undefined;
  orderBy: IssueOrder;
  withCycles: boolean;
  includeArchived: boolean;
  includeTrashed: boolean;
  filter?: unknown;
  query?: string | null | undefined;
}>;


export type WorkspaceIssueListQuery = { issues: { edges: Array<{ node: { id: string, number: number, title: string, description: string | null, dueDate: string | null, estimate: number | null, startedAt: string | null, completedAt: string | null, canceledAt: string | null, priority: number | null, assignee: { id: string, name: string } | null, status: { id: string, type: IssueStatusType, name: string }, cycle?: { id: string, number: number } | null, parent: { id: string, number: number, title: string } | null, project: { id: string, name: string } | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type WorkspaceIssueCountQueryVariables = Exact<{
  includeArchived: boolean;
  includeTrashed: boolean;
  filter?: unknown;
  query?: string | null | undefined;
}>;


export type WorkspaceIssueCountQuery = { issuesCount: { count: number, precision: CountPrecision } };

export type CreateIssueMutationVariables = Exact<{
  input: CreateIssueInput;
}>;


export type CreateIssueMutation = { createIssue: { id: string } };

export type UpdateIssueMutationVariables = Exact<{
  id: string | number;
  input: UpdateIssueInput;
}>;


export type UpdateIssueMutation = { updateIssue: { id: string } };

export type ArchiveIssueMutationVariables = Exact<{
  id: string | number;
}>;


export type ArchiveIssueMutation = { archiveIssue: { id: string } };

export type MoveIssueMutationVariables = Exact<{
  id: string | number;
  input: MoveIssueInput;
}>;


export type MoveIssueMutation = { moveIssue: { id: string } };

export type UnarchiveIssueMutationVariables = Exact<{
  id: string | number;
}>;


export type UnarchiveIssueMutation = { unarchiveIssue: { id: string } };

export type DeleteIssueMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteIssueMutation = { deleteIssue: string };

export type IssueProjectChoicesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type IssueProjectChoicesQuery = { projects: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type WorkspaceLabelsQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type WorkspaceLabelsQuery = { labels: { edges: Array<{ node: { id: string, name: string, color: string, description: string | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type CreateWorkspaceLabelMutationVariables = Exact<{
  input: CreateLabelInput;
}>;


export type CreateWorkspaceLabelMutation = { createLabel: { id: string } };

export type UpdateWorkspaceLabelMutationVariables = Exact<{
  id: string | number;
  input: UpdateLabelInput;
}>;


export type UpdateWorkspaceLabelMutation = { updateLabel: { id: string } };

export type DeleteWorkspaceLabelMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteWorkspaceLabelMutation = { deleteLabel: string };

export type GetCurrentWorkspaceFromWorkspaceLayoutQueryVariables = Exact<{
  workspaceSlug: string;
}>;


export type GetCurrentWorkspaceFromWorkspaceLayoutQuery = { workspace: { id: string, name: string, slug: string, language: string, timezone: string, createdAt: string, updatedAt: string } | null, currentWorkspaceMember: { workspaceId: string, id: string, roles: Array<WorkspaceRole>, permissions: Array<WorkspacePermission>, type: WorkspaceMemberType, status: WorkspaceMemberStatus, name: string, email: string | null } | null, currentAbilityRules: Array<{ actions: Array<string>, subjects: Array<string>, fields: Array<string> | null, conditions: Record<string, unknown> | null, inverted: boolean, reason: string | null }> };

export type SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutationVariables = Exact<{
  id: string | number;
  input: SetWorkspaceMemberPermissionsInput;
}>;


export type SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutation = { setWorkspaceMemberPermissions: { id: string } };

export type UpdateWorkspaceMemberFromWorkspaceMemberRouteMutationVariables = Exact<{
  id: string | number;
  input: UpdateWorkspaceMemberInput;
}>;


export type UpdateWorkspaceMemberFromWorkspaceMemberRouteMutation = { updateWorkspaceMember: { id: string } | null };

export type SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutationVariables = Exact<{
  id: string | number;
  input: SetWorkspaceMemberRolesInput;
}>;


export type SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutation = { setWorkspaceMemberRoles: { id: string } };

export type GetWorkspaceMemberNeighborsQueryVariables = Exact<{
  cursor: string;
  query?: string | null | undefined;
  filter?: unknown;
  orderBy?: WorkspaceMemberOrder | null | undefined;
}>;


export type GetWorkspaceMemberNeighborsQuery = { selectedWorkspace: { id: string, previous: { edges: Array<{ cursor: string, node: { id: string } }> }, next: { edges: Array<{ cursor: string, node: { id: string } }> } } | null };

export type GetWorkspaceMemberFromWorkspaceMemberRouteQueryVariables = Exact<{
  id: string | number;
}>;


export type GetWorkspaceMemberFromWorkspaceMemberRouteQuery = { workspaceMember: { workspaceId: string, id: string, roles: Array<WorkspaceRole>, permissions: Array<WorkspacePermission>, type: WorkspaceMemberType, status: WorkspaceMemberStatus, name: string, email: string | null, createdAt: string, updatedAt: string } | null, workspaceRoles: Array<{ role: WorkspaceRole, grantable: boolean }>, workspacePermissions: Array<{ permission: WorkspacePermission, grantable: boolean }> };

export type RemoveWorkspaceMemberFromWorkspaceMemberRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type RemoveWorkspaceMemberFromWorkspaceMemberRouteMutation = { removeWorkspaceMember: { id: string } };

export type UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutationVariables = Exact<{
  id: string | number;
  input: UpdateWorkspaceMemberInput;
}>;


export type UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutation = { updateWorkspaceMember: { id: string } | null };

export type GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQueryVariables = Exact<{ [key: string]: never; }>;


export type GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQuery = { workspaceRoles: Array<{ role: WorkspaceRole, grantable: boolean }>, workspacePermissions: Array<{ permission: WorkspacePermission, grantable: boolean }> };

export type GetRolesFromInviteWorkspaceMemberRouteQueryVariables = Exact<{ [key: string]: never; }>;


export type GetRolesFromInviteWorkspaceMemberRouteQuery = { workspaceRoles: Array<{ role: WorkspaceRole, grantable: boolean }> };

export type CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutationVariables = Exact<{
  input: CreateWorkspaceInvitationInput;
}>;


export type CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutation = { createWorkspaceInvitation: { id: string } };

export type GetWorkspaceMembersFromWorkspaceMembersRouteQueryVariables = Exact<{
  after?: string | null | undefined;
  before?: string | null | undefined;
  first?: number | null | undefined;
  last?: number | null | undefined;
  filter?: unknown;
  orderBy?: WorkspaceMemberOrder | null | undefined;
  query?: string | null | undefined;
  invitationFirst?: number | null | undefined;
  invitationLast?: number | null | undefined;
  invitationAfter?: string | null | undefined;
  invitationBefore?: string | null | undefined;
  invitationFilter?: unknown;
  includeWorkspaceInvitations?: boolean;
}>;


export type GetWorkspaceMembersFromWorkspaceMembersRouteQuery = { selectedWorkspace: { members: { edges: Array<{ node: { workspaceId: string, id: string, roles: Array<WorkspaceRole>, status: WorkspaceMemberStatus, type: WorkspaceMemberType, createdAt: string, name: string, email: string | null } }>, pageInfo: { endCursor: string | null, hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null } }, invitations?: { edges: Array<{ node: { workspaceId: string, id: string, email: string, roles: Array<WorkspaceRole>, status: WorkspaceInvitationStatus, expiresAt: string } }>, pageInfo: { endCursor: string | null, startCursor: string | null, hasNextPage: boolean, hasPreviousPage: boolean } } } | null };

export type CancelWorkspaceInvitationFromWorkspaceMembersRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type CancelWorkspaceInvitationFromWorkspaceMembersRouteMutation = { cancelWorkspaceInvitation: { id: string } };

export type WorkspaceProjectLabelsQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type WorkspaceProjectLabelsQuery = { labels: { edges: Array<{ node: { id: string, name: string, color: string, description: string | null } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type CreateWorkspaceProjectLabelMutationVariables = Exact<{
  input: CreateProjectLabelInput;
}>;


export type CreateWorkspaceProjectLabelMutation = { createProjectLabel: { id: string } };

export type UpdateWorkspaceProjectLabelMutationVariables = Exact<{
  id: string | number;
  input: UpdateProjectLabelInput;
}>;


export type UpdateWorkspaceProjectLabelMutation = { updateProjectLabel: { id: string } };

export type DeleteWorkspaceProjectLabelMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteWorkspaceProjectLabelMutation = { deleteProjectLabel: string };

export type WorkspaceProjectStatusesForSettingsQueryVariables = Exact<{ [key: string]: never; }>;


export type WorkspaceProjectStatusesForSettingsQuery = { selectedWorkspace: { id: string, projectStatuses: { edges: Array<{ node: { id: string, name: string, color: string, description: string | null, type: ProjectStatusType, indefinite: boolean, archivedAt: string | null } }> } } | null };

export type CreateProjectStatusMutationVariables = Exact<{
  input: CreateProjectStatusInput;
}>;


export type CreateProjectStatusMutation = { createProjectStatus: { id: string } };

export type UpdateProjectStatusMutationVariables = Exact<{
  id: string | number;
  input: UpdateProjectStatusInput;
}>;


export type UpdateProjectStatusMutation = { updateProjectStatus: { id: string } };

export type MoveProjectStatusMutationVariables = Exact<{
  id: string | number;
  input: MoveProjectStatusInput;
}>;


export type MoveProjectStatusMutation = { moveProjectStatus: { id: string } };

export type ArchiveProjectStatusMutationVariables = Exact<{
  id: string | number;
}>;


export type ArchiveProjectStatusMutation = { archiveProjectStatus: { id: string } };

export type RestoreProjectStatusMutationVariables = Exact<{
  id: string | number;
}>;


export type RestoreProjectStatusMutation = { unarchiveProjectStatus: { id: string } };

export type WorkspaceProjectQueryVariables = Exact<{
  projectId: string | number;
  after?: string | null | undefined;
  withMembers: boolean;
  memberAfter?: string | null | undefined;
}>;


export type WorkspaceProjectQuery = { project: { id: string, name: string, description: string | null, startDate: string | null, targetDate: string | null, priority: number | null, archivedAt: string | null, trashedAt: string | null, leader?: { id: string, name: string } | null, members?: { edges: Array<{ node: { id: string, name: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } }, status: { id: string, name: string, color: string, type: ProjectStatusType }, issues: { edges: Array<{ node: { id: string, number: number, title: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } } | null };

export type CreateProjectMutationVariables = Exact<{
  input: CreateProjectInput;
}>;


export type CreateProjectMutation = { createProject: { id: string } };

export type UpdateProjectMutationVariables = Exact<{
  id: string | number;
  input: UpdateProjectInput;
}>;


export type UpdateProjectMutation = { updateProject: { id: string } };

export type AssignedProjectLabelsQueryVariables = Exact<{
  projectId: string | number;
}>;


export type AssignedProjectLabelsQuery = { project: { id: string, labels: { edges: Array<{ node: { id: string, name: string, color: string } }> } } | null };

export type ProjectLabelChoicesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type ProjectLabelChoicesQuery = { labels: { edges: Array<{ node: { id: string, name: string, color: string } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type AssignProjectLabelsMutationVariables = Exact<{
  id: string | number;
  input: UpdateProjectInput;
}>;


export type AssignProjectLabelsMutation = { updateProject: { id: string } };

export type WorkspaceProjectStatusOptionsQueryVariables = Exact<{
  includeArchived: boolean;
}>;


export type WorkspaceProjectStatusOptionsQuery = { selectedWorkspace: { id: string, projectStatuses: { edges: Array<{ node: { id: string, name: string, type: ProjectStatusType } }> } } | null };

export type WorkspaceProjectsQueryVariables = Exact<{
  after?: string | null | undefined;
  includeTrashed: boolean;
  includeArchived: boolean;
  filter?: unknown;
  query?: string | null | undefined;
}>;


export type WorkspaceProjectsQuery = { projects: { edges: Array<{ node: { id: string, name: string, description: string | null, status: { id: string, name: string, color: string, type: ProjectStatusType } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type WorkspaceProjectCountQueryVariables = Exact<{
  includeTrashed: boolean;
  includeArchived: boolean;
  filter?: unknown;
  query?: string | null | undefined;
}>;


export type WorkspaceProjectCountQuery = { projectsCount: { count: number, precision: CountPrecision } };

export type ArchiveProjectMutationVariables = Exact<{
  id: string | number;
}>;


export type ArchiveProjectMutation = { archiveProject: { id: string } };

export type DeleteProjectMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteProjectMutation = { deleteProject: string };

export type UnarchiveProjectMutationVariables = Exact<{
  id: string | number;
}>;


export type UnarchiveProjectMutation = { unarchiveProject: { id: string } };

export type UpdateWorkspaceFromSettingsRouteMutationVariables = Exact<{
  id: string | number;
  input: UpdateWorkspaceInput;
}>;


export type UpdateWorkspaceFromSettingsRouteMutation = { updateWorkspace: { id: string } };

export type DeleteWorkspaceFromSettingsRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteWorkspaceFromSettingsRouteMutation = { deleteWorkspace: { id: string } };

export type LeaveWorkspaceFromSettingsRouteMutationVariables = Exact<{ [key: string]: never; }>;


export type LeaveWorkspaceFromSettingsRouteMutation = { leaveWorkspace: { memberId: string } };

export type WorkspaceTriageQueryVariables = Exact<{
  view: IssueTriageView;
  after?: string | null | undefined;
}>;


export type WorkspaceTriageQuery = { selectedWorkspace: { id: string, issueStatuses: { edges: Array<{ node: { id: string, type: IssueStatusType, archivedAt: string | null } }> } } | null, issues: { edges: Array<{ node: { id: string, number: number, title: string, triageSnoozedUntil: string | null, status: { id: string, name: string, type: IssueStatusType } } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } }, ready: { count: number, precision: CountPrecision }, snoozed: { count: number, precision: CountPrecision } };

export type EnableWorkspaceTriageMutationVariables = Exact<{ [key: string]: never; }>;


export type EnableWorkspaceTriageMutation = { createIssueStatus: { id: string } };

export type SubmitIssueToTriageMutationVariables = Exact<{
  title: string;
}>;


export type SubmitIssueToTriageMutation = { createIssue: { id: string } };

export type TriageIssueMutationVariables = Exact<{
  id: string | number;
  input: TriageIssueInput;
}>;


export type TriageIssueMutation = { triageIssue: { id: string } };

export type GetFirstWorkspaceFromWorkspacesRouteQueryVariables = Exact<{ [key: string]: never; }>;


export type GetFirstWorkspaceFromWorkspacesRouteQuery = { currentUser: { workspaces: { edges: Array<{ node: { id: string, slug: string } }> } } | null };

export type SignInFromLoginFormMutationVariables = Exact<{
  input: AuthSignInInput;
}>;


export type SignInFromLoginFormMutation = { signIn: { user: { id: string } } };

export type SignUpFromLoginFormMutationVariables = Exact<{
  input: AuthSignUpInput;
}>;


export type SignUpFromLoginFormMutation = { signUp: { id: string } };

export type GetSocialProvidersFromLoginFormQueryVariables = Exact<{ [key: string]: never; }>;


export type GetSocialProvidersFromLoginFormQuery = { socialProviders: Array<{ id: string, name: string }> };

export type SignInSocialFromLoginFormMutationVariables = Exact<{
  input: AuthSignInSocialInput;
}>;


export type SignInSocialFromLoginFormMutation = { signInSocial: { redirect: boolean, url: string | null } };

export type RequestPasswordResetFromForgotPasswordMutationVariables = Exact<{
  input: AuthRequestPasswordResetInput;
}>;


export type RequestPasswordResetFromForgotPasswordMutation = { requestPasswordReset: { status: boolean } };

export type GetCurrentUserFromAuthLayoutQueryVariables = Exact<{ [key: string]: never; }>;


export type GetCurrentUserFromAuthLayoutQuery = { currentUser: { id: string } | null };

export type ResetPasswordFromResetPasswordMutationVariables = Exact<{
  input: AuthResetPasswordInput;
}>;


export type ResetPasswordFromResetPasswordMutation = { resetPassword: boolean };

export type SendVerificationEmailFromVerifyEmailMutationVariables = Exact<{
  input: AuthSendVerificationEmailInput;
}>;


export type SendVerificationEmailFromVerifyEmailMutation = { sendVerificationEmail: boolean };

export type GetCurrentUserFromInviteRouteQueryVariables = Exact<{ [key: string]: never; }>;


export type GetCurrentUserFromInviteRouteQuery = { currentUser: { id: string, name: string, email: string } | null };

export type GetWorkspaceInvitationFromInviteRouteQueryVariables = Exact<{
  id: string | number;
}>;


export type GetWorkspaceInvitationFromInviteRouteQuery = { workspaceInvitation: { workspaceId: string, id: string, email: string, roles: Array<WorkspaceRole>, status: WorkspaceInvitationStatus, expiresAt: string, workspace: { id: string, slug: string, name: string } } | null };

export type AcceptWorkspaceInvitationFromInviteRouteMutationVariables = Exact<{
  id: string | number;
}>;


export type AcceptWorkspaceInvitationFromInviteRouteMutation = { acceptWorkspaceInvitation: { id: string, memberId: string, workspaceId: string } };

export type AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutationVariables = Exact<{
  input: AddWorkspaceMemberInput;
}>;


export type AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutation = { addWorkspaceMember: { id: string } };

export type RevokeUserApiKeyMutationVariables = Exact<{
  id: string | number;
}>;


export type RevokeUserApiKeyMutation = { revokeUserApiKey: { id: string, revokedAt: string | null } };

export type RevokeWorkspaceApiKeyMutationVariables = Exact<{
  id: string | number;
}>;


export type RevokeWorkspaceApiKeyMutation = { revokeWorkspaceApiKey: { id: string, revokedAt: string | null } };

export type UpdateUserApiKeyMutationVariables = Exact<{
  id: string | number;
  input: UpdateUserApiKeyInput;
}>;


export type UpdateUserApiKeyMutation = { updateUserApiKey: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<UserApiKeyPermission>, createdAt: string, lastUsedAt: string | null, expiresAt: string | null } };

export type UpdateWorkspaceApiKeyMutationVariables = Exact<{
  id: string | number;
  input: UpdateWorkspaceApiKeyInput;
}>;


export type UpdateWorkspaceApiKeyMutation = { updateWorkspaceApiKey: { id: string, name: string, start: string | null, prefix: string | null, revokedAt: string | null, permissions: Array<WorkspaceApiKeyPermission>, createdAt: string, lastUsedAt: string | null, expiresAt: string | null } };

export type SystemAccountPermissionChoicesQueryVariables = Exact<{ [key: string]: never; }>;


export type SystemAccountPermissionChoicesQuery = { systemAccountPermissions: Array<{ permission: SystemAccountPermission, grantable: boolean, default: boolean }> };

export type ManagedSystemAccountQueryVariables = Exact<{
  id: string | number;
}>;


export type ManagedSystemAccountQuery = { systemAccount: { id: string, name: string, enabled: boolean, permissions: Array<SystemAccountPermission>, createdById: string | null, createdAt: string, updatedAt: string } | null };

export type CreateManagedSystemAccountMutationVariables = Exact<{
  input: CreateSystemAccountInput;
}>;


export type CreateManagedSystemAccountMutation = { createSystemAccount: { id: string } };

export type UpdateManagedSystemAccountMutationVariables = Exact<{
  id: string | number;
  input: UpdateSystemAccountInput;
}>;


export type UpdateManagedSystemAccountMutation = { updateSystemAccount: { id: string } };

export type DeleteManagedSystemAccountMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteManagedSystemAccountMutation = { deleteSystemAccount: { id: string } };

export type CreateSystemApiKeyMutationVariables = Exact<{
  input: CreateSystemApiKeyInput;
}>;


export type CreateSystemApiKeyMutation = { createSystemApiKey: { apiKey: string, entity: { id: string } } };

export type SystemApiKeyQueryVariables = Exact<{
  id: string | number;
}>;


export type SystemApiKeyQuery = { systemApiKey: { id: string, name: string, revokedAt: string | null, permissions: Array<SystemApiKeyPermission>, prefix: string | null, start: string | null, createdAt: string, updatedAt: string, lastUsedAt: string | null, expiresAt: string | null, systemAccount: { __typename: 'SystemAccount', id: string, name: string } | null } | null };

export type UpdateSystemApiKeyMutationVariables = Exact<{
  id: string | number;
  input: UpdateSystemApiKeyInput;
}>;


export type UpdateSystemApiKeyMutation = { updateSystemApiKey: { id: string } };

export type SystemKeyPermissionChoicesQueryVariables = Exact<{
  systemAccountId?: string | number | null | undefined;
  apiKeyId?: string | number | null | undefined;
}>;


export type SystemKeyPermissionChoicesQuery = { systemApiKeyPermissions: Array<{ permission: SystemApiKeyPermission, grantable: boolean, default: boolean }> };

export type SystemKeyAccountChoicesQueryVariables = Exact<{
  after?: string | null | undefined;
}>;


export type SystemKeyAccountChoicesQuery = { systemAccounts: { edges: Array<{ node: { id: string, name: string, apiKeyPermissions: Array<{ permission: SystemApiKeyPermission, grantable: boolean, default: boolean }> } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type RevokeSystemApiKeyMutationVariables = Exact<{
  id: string | number;
}>;


export type RevokeSystemApiKeyMutation = { revokeSystemApiKey: { id: string, revokedAt: string | null } };

export type GetPasswordPolicyQueryVariables = Exact<{ [key: string]: never; }>;


export type GetPasswordPolicyQuery = { passwordPolicy: { minLength: number, maxLength: number } };

export type RequestTemporaryUploadMutationVariables = Exact<{
  input: Array<TemporaryFileUploadInput> | TemporaryFileUploadInput;
}>;


export type RequestTemporaryUploadMutation = { createTemporaryFileUploads: Array<{ url: string, resourceUrl: string, fields: Array<{ name: string, value: string }> }> };


export const SystemApiKeysDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"systemApiKeys"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"SystemApiKeyFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"SystemApiKeyOrder"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemApiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"systemAccount"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<SystemApiKeysQuery, SystemApiKeysQueryVariables>;
export const ManagedSystemAccountsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"managedSystemAccounts"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"SystemAccountFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"SystemAccountOrder"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemAccounts"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<ManagedSystemAccountsQuery, ManagedSystemAccountsQueryVariables>;
export const GetAdminUserNeighborsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getAdminUserNeighbors"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserOrder"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"previous"},"name":{"kind":"Name","value":"users"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"next"},"name":{"kind":"Name","value":"users"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetAdminUserNeighborsQuery, GetAdminUserNeighborsQueryVariables>;
export const GetUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"sessionsAfter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeSessions"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeRoles"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includePermissions"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}},{"kind":"Field","name":{"kind":"Name","value":"emailVerified"}},{"kind":"Field","name":{"kind":"Name","value":"image"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"banned"}},{"kind":"Field","name":{"kind":"Name","value":"banReason"}},{"kind":"Field","name":{"kind":"Name","value":"banExpiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"sessions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"sessionsAfter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"field"},"value":{"kind":"EnumValue","value":"CREATED_AT"}},{"kind":"ObjectField","name":{"kind":"Name","value":"direction"},"value":{"kind":"EnumValue","value":"DESC"}}]}}],"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeSessions"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}},{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"ipAddress"}},{"kind":"Field","name":{"kind":"Name","value":"userAgent"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"userRoles"},"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeRoles"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"role"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}},{"kind":"Field","name":{"kind":"Name","value":"userPermissions"},"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includePermissions"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}}]}}]} as unknown as DocumentNode<GetUserFromUserRouteQuery, GetUserFromUserRouteQueryVariables>;
export const UpdateManagedUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateManagedUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateUserInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateManagedUserFromUserRouteMutation, UpdateManagedUserFromUserRouteMutationVariables>;
export const SetUserPermissionsFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"setUserPermissionsFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetUserPermissionsInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setUserPermissions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<SetUserPermissionsFromUserRouteMutation, SetUserPermissionsFromUserRouteMutationVariables>;
export const SetUserRolesFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"setUserRolesFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetUserRolesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setUserRoles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<SetUserRolesFromUserRouteMutation, SetUserRolesFromUserRouteMutationVariables>;
export const BanUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"banUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"BanUserInput"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"banUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<BanUserFromUserRouteMutation, BanUserFromUserRouteMutationVariables>;
export const UnbanUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"unbanUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unbanUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UnbanUserFromUserRouteMutation, UnbanUserFromUserRouteMutationVariables>;
export const SetUserPasswordFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"setUserPasswordFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetUserPasswordInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setUserPassword"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<SetUserPasswordFromUserRouteMutation, SetUserPasswordFromUserRouteMutationVariables>;
export const RevokeUserSessionFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeUserSessionFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"userId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeSession"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"userId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"userId"}}},{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<RevokeUserSessionFromUserRouteMutation, RevokeUserSessionFromUserRouteMutationVariables>;
export const RevokeUserSessionsFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeUserSessionsFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"userId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeUserSessions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"userId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"userId"}}}]}]}}]} as unknown as DocumentNode<RevokeUserSessionsFromUserRouteMutation, RevokeUserSessionsFromUserRouteMutationVariables>;
export const DeleteUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"deleteUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<DeleteUserFromUserRouteMutation, DeleteUserFromUserRouteMutationVariables>;
export const ImpersonateUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"impersonateUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"impersonateUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<ImpersonateUserFromUserRouteMutation, ImpersonateUserFromUserRouteMutationVariables>;
export const CreateUserFromCreateUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createUserFromCreateUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateUserInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateUserFromCreateUserRouteMutation, CreateUserFromCreateUserRouteMutationVariables>;
export const GetUsersFromUsersRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getUsersFromUsersRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserOrder"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"users"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}},{"kind":"Field","name":{"kind":"Name","value":"emailVerified"}},{"kind":"Field","name":{"kind":"Name","value":"banned"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<GetUsersFromUsersRouteQuery, GetUsersFromUsersRouteQueryVariables>;
export const SignOutFromSidebarUserDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"signOutFromSidebarUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"signOut"}}]}}]} as unknown as DocumentNode<SignOutFromSidebarUserMutation, SignOutFromSidebarUserMutationVariables>;
export const GetWorkspacesFromWorkspaceSwitcherDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspacesFromWorkspaceSwitcher"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceOrder"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaces"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspacesFromWorkspaceSwitcherQuery, GetWorkspacesFromWorkspaceSwitcherQueryVariables>;
export const GetCurrentUserFromAuthenticatedRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getCurrentUserFromAuthenticatedRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"timezone"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentSession"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"impersonatedById"}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentAbilityRules"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"actions"}},{"kind":"Field","name":{"kind":"Name","value":"subjects"}},{"kind":"Field","name":{"kind":"Name","value":"fields"}},{"kind":"Field","name":{"kind":"Name","value":"conditions"}},{"kind":"Field","name":{"kind":"Name","value":"inverted"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}}]}}]} as unknown as DocumentNode<GetCurrentUserFromAuthenticatedRouteQuery, GetCurrentUserFromAuthenticatedRouteQueryVariables>;
export const StopImpersonatingFromAuthenticatedRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"stopImpersonatingFromAuthenticatedRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"stopImpersonating"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<StopImpersonatingFromAuthenticatedRouteMutation, StopImpersonatingFromAuthenticatedRouteMutationVariables>;
export const OauthConsentWorkspacesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"oauthConsentWorkspaces"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"oauthScopes"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"scope"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaces"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"50"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<OauthConsentWorkspacesQuery, OauthConsentWorkspacesQueryVariables>;
export const GetUserApiKeyDetailsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getUserApiKeyDetails"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"userApiKeyPermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"apiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]}}]} as unknown as DocumentNode<GetUserApiKeyDetailsQuery, GetUserApiKeyDetailsQueryVariables>;
export const GetUserApiKeyNeighborsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getUserApiKeyNeighbors"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserApiKeyFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserApiKeyOrder"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","alias":{"kind":"Name","value":"previous"},"name":{"kind":"Name","value":"apiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"next"},"name":{"kind":"Name","value":"apiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetUserApiKeyNeighborsQuery, GetUserApiKeyNeighborsQueryVariables>;
export const CreateUserApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createUserApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateUserApiKeyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createUserApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"apiKey"}},{"kind":"Field","name":{"kind":"Name","value":"entity"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]}}]} as unknown as DocumentNode<CreateUserApiKeyMutation, CreateUserApiKeyMutationVariables>;
export const GetUserApiKeyOptionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getUserApiKeyOptions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"userApiKeyPermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}}]}}]} as unknown as DocumentNode<GetUserApiKeyOptionsQuery, GetUserApiKeyOptionsQueryVariables>;
export const GetUserApiKeysDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getUserApiKeys"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserApiKeyFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"UserApiKeyOrder"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"apiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetUserApiKeysQuery, GetUserApiKeysQueryVariables>;
export const UpdateUserFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateUserFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthUpdateUserInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateCurrentUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<UpdateUserFromUserRouteMutation, UpdateUserFromUserRouteMutationVariables>;
export const ChangeEmailFromUserRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"changeEmailFromUserRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthChangeEmailInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"changeCurrentUserEmail"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<ChangeEmailFromUserRouteMutation, ChangeEmailFromUserRouteMutationVariables>;
export const ChangePasswordFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"changePasswordFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthChangePasswordInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"changeCurrentUserPassword"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"token"}}]}}]}}]} as unknown as DocumentNode<ChangePasswordFromUserSecurityMutation, ChangePasswordFromUserSecurityMutationVariables>;
export const GetSessionsFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getSessionsFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"sessions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"field"},"value":{"kind":"EnumValue","value":"CREATED_AT"}},{"kind":"ObjectField","name":{"kind":"Name","value":"direction"},"value":{"kind":"EnumValue","value":"DESC"}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}},{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"current"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"ipAddress"}},{"kind":"Field","name":{"kind":"Name","value":"userAgent"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetSessionsFromUserSecurityQuery, GetSessionsFromUserSecurityQueryVariables>;
export const RevokeSessionFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeSessionFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeCurrentUserSession"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<RevokeSessionFromUserSecurityMutation, RevokeSessionFromUserSecurityMutationVariables>;
export const RevokeOtherSessionsFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeOtherSessionsFromUserSecurity"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeCurrentUserOtherSessions"}}]}}]} as unknown as DocumentNode<RevokeOtherSessionsFromUserSecurityMutation, RevokeOtherSessionsFromUserSecurityMutationVariables>;
export const GetAccountsFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getAccountsFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"accounts"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"field"},"value":{"kind":"EnumValue","value":"CREATED_AT"}},{"kind":"ObjectField","name":{"kind":"Name","value":"direction"},"value":{"kind":"EnumValue","value":"DESC"}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}},{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"accountId"}},{"kind":"Field","name":{"kind":"Name","value":"providerId"}},{"kind":"Field","name":{"kind":"Name","value":"scopes"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetAccountsFromUserSecurityQuery, GetAccountsFromUserSecurityQueryVariables>;
export const GetSocialProvidersFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getSocialProvidersFromUserSecurity"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"socialProviders"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]} as unknown as DocumentNode<GetSocialProvidersFromUserSecurityQuery, GetSocialProvidersFromUserSecurityQueryVariables>;
export const UnlinkAccountFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"unlinkAccountFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unlinkCurrentUserAccount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<UnlinkAccountFromUserSecurityMutation, UnlinkAccountFromUserSecurityMutationVariables>;
export const LinkAccountFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"linkAccountFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthLinkSocialAccountInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"linkCurrentUserAccount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"redirect"}}]}}]}}]} as unknown as DocumentNode<LinkAccountFromUserSecurityMutation, LinkAccountFromUserSecurityMutationVariables>;
export const DeleteUserFromUserSecurityDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"deleteUserFromUserSecurity"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthDeleteUserInput"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteCurrentUser"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"success"}},{"kind":"Field","name":{"kind":"Name","value":"message"}}]}}]}}]} as unknown as DocumentNode<DeleteUserFromUserSecurityMutation, DeleteUserFromUserSecurityMutationVariables>;
export const CreateWorkspaceFromCreateWorkspaceRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createWorkspaceFromCreateWorkspaceRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateWorkspaceInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createWorkspace"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceFromCreateWorkspaceRouteMutation, CreateWorkspaceFromCreateWorkspaceRouteMutationVariables>;
export const CreatedWorkspaceSlugDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"CreatedWorkspaceSlug"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspace"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}}]}}]}}]} as unknown as DocumentNode<CreatedWorkspaceSlugQuery, CreatedWorkspaceSlugQueryVariables>;
export const GetWorkspacesFromUserWorkspacesRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspacesFromUserWorkspacesRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceOrder"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationFirst"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationLast"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationAfter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationBefore"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaces"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"invitations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationFirst"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationLast"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationAfter"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationBefore"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"field"},"value":{"kind":"EnumValue","value":"CREATED_AT"}},{"kind":"ObjectField","name":{"kind":"Name","value":"direction"},"value":{"kind":"EnumValue","value":"DESC"}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"workspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspacesFromUserWorkspacesRouteQuery, GetWorkspacesFromUserWorkspacesRouteQueryVariables>;
export const AcceptWorkspaceInvitationFromUserWorkspacesRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"acceptWorkspaceInvitationFromUserWorkspacesRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"acceptWorkspaceInvitation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<AcceptWorkspaceInvitationFromUserWorkspacesRouteMutation, AcceptWorkspaceInvitationFromUserWorkspacesRouteMutationVariables>;
export const RejectWorkspaceInvitationFromUserWorkspacesRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"rejectWorkspaceInvitationFromUserWorkspacesRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"rejectWorkspaceInvitation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<RejectWorkspaceInvitationFromUserWorkspacesRouteMutation, RejectWorkspaceInvitationFromUserWorkspacesRouteMutationVariables>;
export const WorkspaceAgentSkillsListDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceAgentSkillsList"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"agentSkills"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"instructions"}},{"kind":"Field","name":{"kind":"Name","value":"member"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceAgentSkillsListQuery, WorkspaceAgentSkillsListQueryVariables>;
export const CreateWorkspaceAgentSkillDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateWorkspaceAgentSkill"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateAgentSkillInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createAgentSkill"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceAgentSkillMutation, CreateWorkspaceAgentSkillMutationVariables>;
export const UpdateWorkspaceAgentSkillDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateWorkspaceAgentSkill"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateAgentSkillInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateAgentSkill"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceAgentSkillMutation, UpdateWorkspaceAgentSkillMutationVariables>;
export const DeleteWorkspaceAgentSkillDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteWorkspaceAgentSkill"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteAgentSkill"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteWorkspaceAgentSkillMutation, DeleteWorkspaceAgentSkillMutationVariables>;
export const WorkspaceAgentConversationsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceAgentConversations"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"agentConversations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceAgentConversationsQuery, WorkspaceAgentConversationsQueryVariables>;
export const CreateAgentConversationDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateAgentConversation"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createAgentConversation"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateAgentConversationMutation, CreateAgentConversationMutationVariables>;
export const AgentConversationHistoryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"AgentConversationHistory"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"agentConversation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"messages"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"IntValue","value":"40"}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"role"}},{"kind":"Field","name":{"kind":"Name","value":"parts"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}}]}}]}}]}}]}}]} as unknown as DocumentNode<AgentConversationHistoryQuery, AgentConversationHistoryQueryVariables>;
export const GetWorkspaceApiKeyDetailsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceApiKeyDetails"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceApiKeyPermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}},{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"apiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"member"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceApiKeyDetailsQuery, GetWorkspaceApiKeyDetailsQueryVariables>;
export const GetWorkspaceApiKeyNeighborsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceApiKeyNeighbors"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceApiKeyFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceApiKeyOrder"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"previous"},"name":{"kind":"Name","value":"workspaceApiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"next"},"name":{"kind":"Name","value":"workspaceApiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceApiKeyNeighborsQuery, GetWorkspaceApiKeyNeighborsQueryVariables>;
export const CreateWorkspaceApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createWorkspaceApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateWorkspaceApiKeyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createWorkspaceApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"apiKey"}},{"kind":"Field","name":{"kind":"Name","value":"entity"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceApiKeyMutation, CreateWorkspaceApiKeyMutationVariables>;
export const GetWorkspaceApiKeyOptionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceApiKeyOptions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeWorkspaceMembers"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"memberFilter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeWorkspaceMembers"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"memberFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"workspaceApiKeyPermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceApiKeyOptionsQuery, GetWorkspaceApiKeyOptionsQueryVariables>;
export const GetWorkspaceApiKeysDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceApiKeys"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceApiKeyFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceApiKeyOrder"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceApiKeys"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"member"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceApiKeysQuery, GetWorkspaceApiKeysQueryVariables>;
export const CreateWorkspaceFileDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateWorkspaceFile"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateWorkspaceFileInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createWorkspaceFile"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceFileMutation, CreateWorkspaceFileMutationVariables>;
export const FileImportStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"FileImportStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"file"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}}]}}]} as unknown as DocumentNode<FileImportStatusQuery, FileImportStatusQueryVariables>;
export const EnableCyclesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"EnableCycles"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"EnableCyclesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"enableCycles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<EnableCyclesMutation, EnableCyclesMutationVariables>;
export const CycleIssuesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"CycleIssues"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueFilter"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"completed"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueFilter"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issues"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"estimate"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"total"},"name":{"kind":"Name","value":"issuesCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"precision"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"completed"},"name":{"kind":"Name","value":"issuesCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"completed"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"precision"}}]}}]}}]} as unknown as DocumentNode<CycleIssuesQuery, CycleIssuesQueryVariables>;
export const WorkspaceCyclesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceCycles"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cycles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"startDate"}},{"kind":"Field","name":{"kind":"Name","value":"endDate"}},{"kind":"Field","name":{"kind":"Name","value":"closedAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceCyclesQuery, WorkspaceCyclesQueryVariables>;
export const WorkspaceFilesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceFiles"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceFileFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"files"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"filename"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"mimeType"}},{"kind":"Field","name":{"kind":"Name","value":"size"}},{"kind":"Field","name":{"kind":"Name","value":"alt"}},{"kind":"Field","name":{"kind":"Name","value":"used"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceFilesQuery, WorkspaceFilesQueryVariables>;
export const UpdateWorkspaceFileDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateWorkspaceFile"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkspaceFileInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkspaceFile"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceFileMutation, UpdateWorkspaceFileMutationVariables>;
export const DeleteWorkspaceFileDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteWorkspaceFile"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteWorkspaceFile"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteWorkspaceFileMutation, DeleteWorkspaceFileMutationVariables>;
export const ActiveWorkspaceMembersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ActiveWorkspaceMembers"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<ActiveWorkspaceMembersQuery, ActiveWorkspaceMembersQueryVariables>;
export const CreateFormCustomFieldsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"CreateFormCustomFields"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"ownerType"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CustomFieldOwnerType"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"customFieldDefinitions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"ownerType"},"value":{"kind":"Variable","name":{"kind":"Name","value":"ownerType"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"validations"}},{"kind":"Field","name":{"kind":"Name","value":"readRoles"}},{"kind":"Field","name":{"kind":"Name","value":"writeRoles"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<CreateFormCustomFieldsQuery, CreateFormCustomFieldsQueryVariables>;
export const WorkspaceIssueStatusesForSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceIssueStatusesForSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"issueStatuses"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"50"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceIssueStatusesForSettingsQuery, WorkspaceIssueStatusesForSettingsQueryVariables>;
export const CreateIssueStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateIssueStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateIssueStatusInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createIssueStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateIssueStatusMutation, CreateIssueStatusMutationVariables>;
export const UpdateIssueStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIssueStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateIssueStatusInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIssueStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateIssueStatusMutation, UpdateIssueStatusMutationVariables>;
export const MoveIssueStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"MoveIssueStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"MoveIssueStatusInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"moveIssueStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<MoveIssueStatusMutation, MoveIssueStatusMutationVariables>;
export const IssueCommentsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueComments"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"showFiles"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"comments"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"15"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"body"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"createdBy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"bodyFiles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}}],"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"showFiles"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"filename"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<IssueCommentsQuery, IssueCommentsQueryVariables>;
export const PostIssueCommentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"PostIssueComment"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateCommentInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createComment"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<PostIssueCommentMutation, PostIssueCommentMutationVariables>;
export const EditIssueCommentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"EditIssueComment"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateCommentInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateComment"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<EditIssueCommentMutation, EditIssueCommentMutationVariables>;
export const RemoveIssueCommentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RemoveIssueComment"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteComment"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<RemoveIssueCommentMutation, RemoveIssueCommentMutationVariables>;
export const IssueDescriptionFilesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueDescriptionFiles"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"descriptionFiles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"filename"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<IssueDescriptionFilesQuery, IssueDescriptionFilesQueryVariables>;
export const AssignedIssueLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"AssignedIssueLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"labels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<AssignedIssueLabelsQuery, AssignedIssueLabelsQueryVariables>;
export const IssueLabelChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueLabelChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"labels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<IssueLabelChoicesQuery, IssueLabelChoicesQueryVariables>;
export const AssignIssueLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"AssignIssueLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<AssignIssueLabelsMutation, AssignIssueLabelsMutationVariables>;
export const IssueRelationTargetChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueRelationTargetChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issues"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<IssueRelationTargetChoicesQuery, IssueRelationTargetChoicesQueryVariables>;
export const CreateIssueRelationDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateIssueRelation"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateIssueRelationInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createIssueRelation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateIssueRelationMutation, CreateIssueRelationMutationVariables>;
export const UpdateIssueRelationDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIssueRelation"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateIssueRelationInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIssueRelation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateIssueRelationMutation, UpdateIssueRelationMutationVariables>;
export const IssueRelationsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueRelations"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"inverseAfter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"relations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"relatedIssue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"inverseRelations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"inverseAfter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"issue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<IssueRelationsQuery, IssueRelationsQueryVariables>;
export const DeleteIssueRelationDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteIssueRelation"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteIssueRelation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteIssueRelationMutation, DeleteIssueRelationMutationVariables>;
export const IssueSubIssuesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueSubIssues"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"issueId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","alias":{"kind":"Name","value":"summaryChildren"},"name":{"kind":"Name","value":"children"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"children"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<IssueSubIssuesQuery, IssueSubIssuesQueryVariables>;
export const UnlinkSubIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UnlinkSubIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UnlinkSubIssueMutation, UnlinkSubIssueMutationVariables>;
export const MoveSubIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"MoveSubIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"MoveIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"moveSubIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<MoveSubIssueMutation, MoveSubIssueMutationVariables>;
export const SubIssueWorkspaceIssueStatusesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SubIssueWorkspaceIssueStatuses"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"issueStatuses"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<SubIssueWorkspaceIssueStatusesQuery, SubIssueWorkspaceIssueStatusesQueryVariables>;
export const CreateSubIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateSubIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateSubIssueMutation, CreateSubIssueMutationVariables>;
export const IssueDetailsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueDetails"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"withCycles"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"duplicateFilter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueRelationFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"archivedAt"}},{"kind":"Field","name":{"kind":"Name","value":"trashedAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueDate"}},{"kind":"Field","name":{"kind":"Name","value":"estimate"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"completedAt"}},{"kind":"Field","name":{"kind":"Name","value":"canceledAt"}},{"kind":"Field","name":{"kind":"Name","value":"cycle"},"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"withCycles"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"triageSnoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"parent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"duplicateRelations"},"name":{"kind":"Name","value":"relations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"duplicateFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"relatedIssue"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"assignee"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}}]} as unknown as DocumentNode<IssueDetailsQuery, IssueDetailsQueryVariables>;
export const IssueFilterMembersDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueFilterMembers"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberFilter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<IssueFilterMembersQuery, IssueFilterMembersQueryVariables>;
export const IssueFilterProjectsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueFilterProjects"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"projects"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<IssueFilterProjectsQuery, IssueFilterProjectsQueryVariables>;
export const IssueFilterLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueFilterLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"labels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<IssueFilterLabelsQuery, IssueFilterLabelsQueryVariables>;
export const IssueParentChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueParentChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issues"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<IssueParentChoicesQuery, IssueParentChoicesQueryVariables>;
export const IssueWorkspaceIssueStatusesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueWorkspaceIssueStatuses"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"issueStatuses"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<IssueWorkspaceIssueStatusesQuery, IssueWorkspaceIssueStatusesQueryVariables>;
export const WorkspaceIssueListDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceIssueList"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueOrder"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"withCycles"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issues"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"includeArchived"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}}},{"kind":"Argument","name":{"kind":"Name","value":"includeTrashed"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"dueDate"}},{"kind":"Field","name":{"kind":"Name","value":"estimate"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"completedAt"}},{"kind":"Field","name":{"kind":"Name","value":"canceledAt"}},{"kind":"Field","name":{"kind":"Name","value":"assignee"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"priority"}},{"kind":"Field","name":{"kind":"Name","value":"cycle"},"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"withCycles"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}}]}},{"kind":"Field","name":{"kind":"Name","value":"parent"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}},{"kind":"Field","name":{"kind":"Name","value":"project"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceIssueListQuery, WorkspaceIssueListQueryVariables>;
export const WorkspaceIssueCountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceIssueCount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"issuesCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"includeArchived"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}}},{"kind":"Argument","name":{"kind":"Name","value":"includeTrashed"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"precision"}}]}}]}}]} as unknown as DocumentNode<WorkspaceIssueCountQuery, WorkspaceIssueCountQueryVariables>;
export const CreateIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateIssueMutation, CreateIssueMutationVariables>;
export const UpdateIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateIssueMutation, UpdateIssueMutationVariables>;
export const ArchiveIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ArchiveIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"archiveIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<ArchiveIssueMutation, ArchiveIssueMutationVariables>;
export const MoveIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"MoveIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"MoveIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"moveIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<MoveIssueMutation, MoveIssueMutationVariables>;
export const UnarchiveIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UnarchiveIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unarchiveIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UnarchiveIssueMutation, UnarchiveIssueMutationVariables>;
export const DeleteIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteIssueMutation, DeleteIssueMutationVariables>;
export const IssueProjectChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"IssueProjectChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"projects"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<IssueProjectChoicesQuery, IssueProjectChoicesQueryVariables>;
export const WorkspaceLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"labels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}},{"kind":"Field","name":{"kind":"Name","value":"description"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceLabelsQuery, WorkspaceLabelsQueryVariables>;
export const CreateWorkspaceLabelDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateWorkspaceLabel"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateLabelInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createLabel"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceLabelMutation, CreateWorkspaceLabelMutationVariables>;
export const UpdateWorkspaceLabelDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateWorkspaceLabel"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateLabelInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateLabel"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceLabelMutation, UpdateWorkspaceLabelMutationVariables>;
export const DeleteWorkspaceLabelDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteWorkspaceLabel"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteLabel"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteWorkspaceLabelMutation, DeleteWorkspaceLabelMutationVariables>;
export const GetCurrentWorkspaceFromWorkspaceLayoutDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getCurrentWorkspaceFromWorkspaceLayout"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"workspaceSlug"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspace"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"slug"},"value":{"kind":"Variable","name":{"kind":"Name","value":"workspaceSlug"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}},{"kind":"Field","name":{"kind":"Name","value":"language"}},{"kind":"Field","name":{"kind":"Name","value":"timezone"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentWorkspaceMember"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}}]}},{"kind":"Field","name":{"kind":"Name","value":"currentAbilityRules"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"actions"}},{"kind":"Field","name":{"kind":"Name","value":"subjects"}},{"kind":"Field","name":{"kind":"Name","value":"fields"}},{"kind":"Field","name":{"kind":"Name","value":"conditions"}},{"kind":"Field","name":{"kind":"Name","value":"inverted"}},{"kind":"Field","name":{"kind":"Name","value":"reason"}}]}}]}}]} as unknown as DocumentNode<GetCurrentWorkspaceFromWorkspaceLayoutQuery, GetCurrentWorkspaceFromWorkspaceLayoutQueryVariables>;
export const SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"setWorkspaceMemberPermissionsFromWorkspaceMemberRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetWorkspaceMemberPermissionsInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setWorkspaceMemberPermissions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutation, SetWorkspaceMemberPermissionsFromWorkspaceMemberRouteMutationVariables>;
export const UpdateWorkspaceMemberFromWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateWorkspaceMemberFromWorkspaceMemberRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkspaceMemberInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkspaceMember"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceMemberFromWorkspaceMemberRouteMutation, UpdateWorkspaceMemberFromWorkspaceMemberRouteMutationVariables>;
export const SetWorkspaceMemberRolesFromWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"setWorkspaceMemberRolesFromWorkspaceMemberRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetWorkspaceMemberRolesInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setWorkspaceMemberRoles"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutation, SetWorkspaceMemberRolesFromWorkspaceMemberRouteMutationVariables>;
export const GetWorkspaceMemberNeighborsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceMemberNeighbors"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberOrder"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","alias":{"kind":"Name","value":"previous"},"name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"next"},"name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"cursor"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cursor"}},{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceMemberNeighborsQuery, GetWorkspaceMemberNeighborsQueryVariables>;
export const GetWorkspaceMemberFromWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceMemberFromWorkspaceMemberRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceMember"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}},{"kind":"Field","name":{"kind":"Name","value":"workspaceRoles"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"role"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}},{"kind":"Field","name":{"kind":"Name","value":"workspacePermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceMemberFromWorkspaceMemberRouteQuery, GetWorkspaceMemberFromWorkspaceMemberRouteQueryVariables>;
export const RemoveWorkspaceMemberFromWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"removeWorkspaceMemberFromWorkspaceMemberRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"removeWorkspaceMember"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<RemoveWorkspaceMemberFromWorkspaceMemberRouteMutation, RemoveWorkspaceMemberFromWorkspaceMemberRouteMutationVariables>;
export const UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateWorkspaceMemberStatusFromWorkspaceMembersRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkspaceMemberInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkspaceMember"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutation, UpdateWorkspaceMemberStatusFromWorkspaceMembersRouteMutationVariables>;
export const GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceRoles"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"role"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}},{"kind":"Field","name":{"kind":"Name","value":"workspacePermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQuery, GetWorkspaceServiceAccountGrantsFromCreateWorkspaceMemberRouteQueryVariables>;
export const GetRolesFromInviteWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getRolesFromInviteWorkspaceMemberRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceRoles"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"role"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}}]}}]}}]} as unknown as DocumentNode<GetRolesFromInviteWorkspaceMemberRouteQuery, GetRolesFromInviteWorkspaceMemberRouteQueryVariables>;
export const CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createWorkspaceInvitationFromInviteWorkspaceMemberRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateWorkspaceInvitationInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createWorkspaceInvitation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutation, CreateWorkspaceInvitationFromInviteWorkspaceMemberRouteMutationVariables>;
export const GetWorkspaceMembersFromWorkspaceMembersRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceMembersFromWorkspaceMembersRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"first"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"last"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceMemberOrder"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationFirst"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationLast"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationAfter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationBefore"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"invitationFilter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"WorkspaceInvitationFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeWorkspaceInvitations"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}},"defaultValue":{"kind":"BooleanValue","value":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"first"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"last"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"Variable","name":{"kind":"Name","value":"orderBy"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"invitations"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationFirst"}}},{"kind":"Argument","name":{"kind":"Name","value":"last"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationLast"}}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationAfter"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationBefore"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"invitationFilter"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"field"},"value":{"kind":"EnumValue","value":"CREATED_AT"}},{"kind":"ObjectField","name":{"kind":"Name","value":"direction"},"value":{"kind":"EnumValue","value":"DESC"}}]}}],"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeWorkspaceInvitations"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"email"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"endCursor"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceMembersFromWorkspaceMembersRouteQuery, GetWorkspaceMembersFromWorkspaceMembersRouteQueryVariables>;
export const CancelWorkspaceInvitationFromWorkspaceMembersRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"cancelWorkspaceInvitationFromWorkspaceMembersRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"cancelWorkspaceInvitation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CancelWorkspaceInvitationFromWorkspaceMembersRouteMutation, CancelWorkspaceInvitationFromWorkspaceMembersRouteMutationVariables>;
export const WorkspaceProjectLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceProjectLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"labels"},"name":{"kind":"Name","value":"projectLabels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}},{"kind":"Field","name":{"kind":"Name","value":"description"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceProjectLabelsQuery, WorkspaceProjectLabelsQueryVariables>;
export const CreateWorkspaceProjectLabelDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateWorkspaceProjectLabel"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateProjectLabelInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createProjectLabel"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateWorkspaceProjectLabelMutation, CreateWorkspaceProjectLabelMutationVariables>;
export const UpdateWorkspaceProjectLabelDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateWorkspaceProjectLabel"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateProjectLabelInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateProjectLabel"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceProjectLabelMutation, UpdateWorkspaceProjectLabelMutationVariables>;
export const DeleteWorkspaceProjectLabelDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteWorkspaceProjectLabel"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteProjectLabel"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteWorkspaceProjectLabelMutation, DeleteWorkspaceProjectLabelMutationVariables>;
export const WorkspaceProjectStatusesForSettingsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceProjectStatusesForSettings"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"projectStatuses"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"50"}},{"kind":"Argument","name":{"kind":"Name","value":"includeArchived"},"value":{"kind":"BooleanValue","value":true}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"indefinite"}},{"kind":"Field","name":{"kind":"Name","value":"archivedAt"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceProjectStatusesForSettingsQuery, WorkspaceProjectStatusesForSettingsQueryVariables>;
export const CreateProjectStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateProjectStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateProjectStatusInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createProjectStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateProjectStatusMutation, CreateProjectStatusMutationVariables>;
export const UpdateProjectStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateProjectStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateProjectStatusInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateProjectStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateProjectStatusMutation, UpdateProjectStatusMutationVariables>;
export const MoveProjectStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"MoveProjectStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"MoveProjectStatusInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"moveProjectStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<MoveProjectStatusMutation, MoveProjectStatusMutationVariables>;
export const ArchiveProjectStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ArchiveProjectStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"archiveProjectStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<ArchiveProjectStatusMutation, ArchiveProjectStatusMutationVariables>;
export const RestoreProjectStatusDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RestoreProjectStatus"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unarchiveProjectStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<RestoreProjectStatusMutation, RestoreProjectStatusMutationVariables>;
export const WorkspaceProjectDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceProject"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"projectId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"withMembers"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"memberAfter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"project"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"projectId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"startDate"}},{"kind":"Field","name":{"kind":"Name","value":"targetDate"}},{"kind":"Field","name":{"kind":"Name","value":"priority"}},{"kind":"Field","name":{"kind":"Name","value":"leader"},"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"withMembers"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"members"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"memberAfter"}}}],"directives":[{"kind":"Directive","name":{"kind":"Name","value":"include"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"if"},"value":{"kind":"Variable","name":{"kind":"Name","value":"withMembers"}}}]}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}},{"kind":"Field","name":{"kind":"Name","value":"archivedAt"}},{"kind":"Field","name":{"kind":"Name","value":"trashedAt"}},{"kind":"Field","name":{"kind":"Name","value":"issues"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceProjectQuery, WorkspaceProjectQueryVariables>;
export const CreateProjectDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateProject"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateProjectInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createProject"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateProjectMutation, CreateProjectMutationVariables>;
export const UpdateProjectDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateProject"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateProjectInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateProject"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateProjectMutation, UpdateProjectMutationVariables>;
export const AssignedProjectLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"AssignedProjectLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"projectId"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"project"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"projectId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"labels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<AssignedProjectLabelsQuery, AssignedProjectLabelsQueryVariables>;
export const ProjectLabelChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ProjectLabelChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","alias":{"kind":"Name","value":"labels"},"name":{"kind":"Name","value":"projectLabels"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<ProjectLabelChoicesQuery, ProjectLabelChoicesQueryVariables>;
export const AssignProjectLabelsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"AssignProjectLabels"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateProjectInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateProject"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<AssignProjectLabelsMutation, AssignProjectLabelsMutationVariables>;
export const WorkspaceProjectStatusOptionsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceProjectStatusOptions"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"projectStatuses"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"50"}},{"kind":"Argument","name":{"kind":"Name","value":"includeArchived"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceProjectStatusOptionsQuery, WorkspaceProjectStatusOptionsQueryVariables>;
export const WorkspaceProjectsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceProjects"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ProjectFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"projects"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"30"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"includeTrashed"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}}},{"kind":"Argument","name":{"kind":"Name","value":"includeArchived"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"color"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<WorkspaceProjectsQuery, WorkspaceProjectsQueryVariables>;
export const WorkspaceProjectCountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceProjectCount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"filter"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ProjectFilter"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"query"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"projectsCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"includeTrashed"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeTrashed"}}},{"kind":"Argument","name":{"kind":"Name","value":"includeArchived"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeArchived"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"Variable","name":{"kind":"Name","value":"filter"}}},{"kind":"Argument","name":{"kind":"Name","value":"query"},"value":{"kind":"Variable","name":{"kind":"Name","value":"query"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"precision"}}]}}]}}]} as unknown as DocumentNode<WorkspaceProjectCountQuery, WorkspaceProjectCountQueryVariables>;
export const ArchiveProjectDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"ArchiveProject"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"archiveProject"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<ArchiveProjectMutation, ArchiveProjectMutationVariables>;
export const DeleteProjectDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteProject"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteProject"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteProjectMutation, DeleteProjectMutationVariables>;
export const UnarchiveProjectDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UnarchiveProject"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unarchiveProject"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UnarchiveProjectMutation, UnarchiveProjectMutationVariables>;
export const UpdateWorkspaceFromSettingsRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateWorkspaceFromSettingsRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkspaceInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkspace"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceFromSettingsRouteMutation, UpdateWorkspaceFromSettingsRouteMutationVariables>;
export const DeleteWorkspaceFromSettingsRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"deleteWorkspaceFromSettingsRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteWorkspace"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<DeleteWorkspaceFromSettingsRouteMutation, DeleteWorkspaceFromSettingsRouteMutationVariables>;
export const LeaveWorkspaceFromSettingsRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"leaveWorkspaceFromSettingsRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"leaveWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"memberId"}}]}}]}}]} as unknown as DocumentNode<LeaveWorkspaceFromSettingsRouteMutation, LeaveWorkspaceFromSettingsRouteMutationVariables>;
export const WorkspaceTriageDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkspaceTriage"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"view"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IssueTriageView"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"selectedWorkspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"issueStatuses"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"50"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"archivedAt"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"issues"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"triage"},"value":{"kind":"Variable","name":{"kind":"Name","value":"view"}}},{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"20"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"orderBy"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"field"},"value":{"kind":"EnumValue","value":"NUMBER"}},{"kind":"ObjectField","name":{"kind":"Name","value":"direction"},"value":{"kind":"EnumValue","value":"ASC"}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"number"}},{"kind":"Field","name":{"kind":"Name","value":"title"}},{"kind":"Field","name":{"kind":"Name","value":"triageSnoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"status"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}},{"kind":"Field","alias":{"kind":"Name","value":"ready"},"name":{"kind":"Name","value":"issuesCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"triage"},"value":{"kind":"EnumValue","value":"READY"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"precision"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"snoozed"},"name":{"kind":"Name","value":"issuesCount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"triage"},"value":{"kind":"EnumValue","value":"SNOOZED"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"count"}},{"kind":"Field","name":{"kind":"Name","value":"precision"}}]}}]}}]} as unknown as DocumentNode<WorkspaceTriageQuery, WorkspaceTriageQueryVariables>;
export const EnableWorkspaceTriageDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"EnableWorkspaceTriage"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createIssueStatus"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"type"},"value":{"kind":"EnumValue","value":"TRIAGE"}},{"kind":"ObjectField","name":{"kind":"Name","value":"name"},"value":{"kind":"StringValue","value":"Triage","block":false}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<EnableWorkspaceTriageMutation, EnableWorkspaceTriageMutationVariables>;
export const SubmitIssueToTriageDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SubmitIssueToTriage"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"title"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"title"},"value":{"kind":"Variable","name":{"kind":"Name","value":"title"}}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<SubmitIssueToTriageMutation, SubmitIssueToTriageMutationVariables>;
export const TriageIssueDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"TriageIssue"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TriageIssueInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"triageIssue"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<TriageIssueMutation, TriageIssueMutationVariables>;
export const GetFirstWorkspaceFromWorkspacesRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getFirstWorkspaceFromWorkspacesRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaces"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"1"}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetFirstWorkspaceFromWorkspacesRouteQuery, GetFirstWorkspaceFromWorkspacesRouteQueryVariables>;
export const SignInFromLoginFormDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"signInFromLoginForm"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthSignInInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"signIn"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}}]} as unknown as DocumentNode<SignInFromLoginFormMutation, SignInFromLoginFormMutationVariables>;
export const SignUpFromLoginFormDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"signUpFromLoginForm"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthSignUpInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"signUp"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<SignUpFromLoginFormMutation, SignUpFromLoginFormMutationVariables>;
export const GetSocialProvidersFromLoginFormDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getSocialProvidersFromLoginForm"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"socialProviders"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]} as unknown as DocumentNode<GetSocialProvidersFromLoginFormQuery, GetSocialProvidersFromLoginFormQueryVariables>;
export const SignInSocialFromLoginFormDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"signInSocialFromLoginForm"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthSignInSocialInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"signInSocial"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"redirect"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}}]} as unknown as DocumentNode<SignInSocialFromLoginFormMutation, SignInSocialFromLoginFormMutationVariables>;
export const RequestPasswordResetFromForgotPasswordDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"requestPasswordResetFromForgotPassword"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthRequestPasswordResetInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"requestPasswordReset"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"status"}}]}}]}}]} as unknown as DocumentNode<RequestPasswordResetFromForgotPasswordMutation, RequestPasswordResetFromForgotPasswordMutationVariables>;
export const GetCurrentUserFromAuthLayoutDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getCurrentUserFromAuthLayout"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<GetCurrentUserFromAuthLayoutQuery, GetCurrentUserFromAuthLayoutQueryVariables>;
export const ResetPasswordFromResetPasswordDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"resetPasswordFromResetPassword"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthResetPasswordInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"resetPassword"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<ResetPasswordFromResetPasswordMutation, ResetPasswordFromResetPasswordMutationVariables>;
export const SendVerificationEmailFromVerifyEmailDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"sendVerificationEmailFromVerifyEmail"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AuthSendVerificationEmailInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"sendVerificationEmail"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<SendVerificationEmailFromVerifyEmailMutation, SendVerificationEmailFromVerifyEmailMutationVariables>;
export const GetCurrentUserFromInviteRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getCurrentUserFromInviteRoute"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"currentUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"email"}}]}}]}}]} as unknown as DocumentNode<GetCurrentUserFromInviteRouteQuery, GetCurrentUserFromInviteRouteQueryVariables>;
export const GetWorkspaceInvitationFromInviteRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getWorkspaceInvitationFromInviteRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceInvitation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"email"}},{"kind":"Field","name":{"kind":"Name","value":"roles"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}},{"kind":"Field","name":{"kind":"Name","value":"workspace"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"slug"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkspaceInvitationFromInviteRouteQuery, GetWorkspaceInvitationFromInviteRouteQueryVariables>;
export const AcceptWorkspaceInvitationFromInviteRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"acceptWorkspaceInvitationFromInviteRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"acceptWorkspaceInvitation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"memberId"}},{"kind":"Field","name":{"kind":"Name","value":"workspaceId"}}]}}]}}]} as unknown as DocumentNode<AcceptWorkspaceInvitationFromInviteRouteMutation, AcceptWorkspaceInvitationFromInviteRouteMutationVariables>;
export const AddWorkspaceServiceAccountFromWorkspaceMembersRouteDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"addWorkspaceServiceAccountFromWorkspaceMembersRoute"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"AddWorkspaceMemberInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"addWorkspaceMember"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutation, AddWorkspaceServiceAccountFromWorkspaceMembersRouteMutationVariables>;
export const RevokeUserApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeUserApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeUserApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}}]}}]}}]} as unknown as DocumentNode<RevokeUserApiKeyMutation, RevokeUserApiKeyMutationVariables>;
export const RevokeWorkspaceApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeWorkspaceApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeWorkspaceApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}}]}}]}}]} as unknown as DocumentNode<RevokeWorkspaceApiKeyMutation, RevokeWorkspaceApiKeyMutationVariables>;
export const UpdateUserApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateUserApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateUserApiKeyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateUserApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]} as unknown as DocumentNode<UpdateUserApiKeyMutation, UpdateUserApiKeyMutationVariables>;
export const UpdateWorkspaceApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateWorkspaceApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkspaceApiKeyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkspaceApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]} as unknown as DocumentNode<UpdateWorkspaceApiKeyMutation, UpdateWorkspaceApiKeyMutationVariables>;
export const SystemAccountPermissionChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"systemAccountPermissionChoices"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemAccountPermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}}]}}]} as unknown as DocumentNode<SystemAccountPermissionChoicesQuery, SystemAccountPermissionChoicesQueryVariables>;
export const ManagedSystemAccountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"managedSystemAccount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemAccount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"createdById"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}}]}}]} as unknown as DocumentNode<ManagedSystemAccountQuery, ManagedSystemAccountQueryVariables>;
export const CreateManagedSystemAccountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createManagedSystemAccount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateSystemAccountInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createSystemAccount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CreateManagedSystemAccountMutation, CreateManagedSystemAccountMutationVariables>;
export const UpdateManagedSystemAccountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateManagedSystemAccount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateSystemAccountInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateSystemAccount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateManagedSystemAccountMutation, UpdateManagedSystemAccountMutationVariables>;
export const DeleteManagedSystemAccountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"deleteManagedSystemAccount"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteSystemAccount"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<DeleteManagedSystemAccountMutation, DeleteManagedSystemAccountMutationVariables>;
export const CreateSystemApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"createSystemApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateSystemApiKeyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createSystemApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"apiKey"}},{"kind":"Field","name":{"kind":"Name","value":"entity"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]}}]} as unknown as DocumentNode<CreateSystemApiKeyMutation, CreateSystemApiKeyMutationVariables>;
export const SystemApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"systemApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"systemAccount"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}}]}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}},{"kind":"Field","name":{"kind":"Name","value":"permissions"}},{"kind":"Field","name":{"kind":"Name","value":"prefix"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastUsedAt"}},{"kind":"Field","name":{"kind":"Name","value":"expiresAt"}}]}}]}}]} as unknown as DocumentNode<SystemApiKeyQuery, SystemApiKeyQueryVariables>;
export const UpdateSystemApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"updateSystemApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateSystemApiKeyInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateSystemApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}},{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<UpdateSystemApiKeyMutation, UpdateSystemApiKeyMutationVariables>;
export const SystemKeyPermissionChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"systemKeyPermissionChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"systemAccountId"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"apiKeyId"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemApiKeyPermissions"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"systemAccountId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"systemAccountId"}}},{"kind":"Argument","name":{"kind":"Name","value":"apiKeyId"},"value":{"kind":"Variable","name":{"kind":"Name","value":"apiKeyId"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}}]}}]} as unknown as DocumentNode<SystemKeyPermissionChoicesQuery, SystemKeyPermissionChoicesQueryVariables>;
export const SystemKeyAccountChoicesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"systemKeyAccountChoices"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"systemAccounts"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"first"},"value":{"kind":"IntValue","value":"100"}},{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"filter"},"value":{"kind":"ObjectValue","fields":[{"kind":"ObjectField","name":{"kind":"Name","value":"enabled"},"value":{"kind":"BooleanValue","value":true}}]}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"edges"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"node"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"apiKeyPermissions"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"permission"}},{"kind":"Field","name":{"kind":"Name","value":"grantable"}},{"kind":"Field","name":{"kind":"Name","value":"default"}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}}]}}]}}]} as unknown as DocumentNode<SystemKeyAccountChoicesQuery, SystemKeyAccountChoicesQueryVariables>;
export const RevokeSystemApiKeyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"revokeSystemApiKey"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"revokeSystemApiKey"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"revokedAt"}}]}}]}}]} as unknown as DocumentNode<RevokeSystemApiKeyMutation, RevokeSystemApiKeyMutationVariables>;
export const GetPasswordPolicyDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"getPasswordPolicy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"passwordPolicy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"minLength"}},{"kind":"Field","name":{"kind":"Name","value":"maxLength"}}]}}]}}]} as unknown as DocumentNode<GetPasswordPolicyQuery, GetPasswordPolicyQueryVariables>;
export const RequestTemporaryUploadDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RequestTemporaryUpload"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"TemporaryFileUploadInput"}}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createTemporaryFileUploads"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"resourceUrl"}},{"kind":"Field","name":{"kind":"Name","value":"fields"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}}]}}]} as unknown as DocumentNode<RequestTemporaryUploadMutation, RequestTemporaryUploadMutationVariables>;