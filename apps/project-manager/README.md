# Project Manager

Nest Boot hosts the [TanStack Start web app](web/) and the project management API on one port. It provides workspaces,
issues, issue labels, issue statuses, cycles, projects, project labels, and project statuses through GraphQL. It uses Auth permissions,
MikroORM, and PostgreSQL row-level security to limit access to each workspace.

## Run locally

Start the repository development services, create the local environment file,
and run the application from the repository root.

```bash
docker compose up -d postgresql mailpit valkey rustfs-init
cp apps/project-manager/.env.example apps/project-manager/.env
pnpm turbo run build --filter=@nest-boot/project-manager^...
pnpm --filter @nest-boot/project-manager nb database migration up
pnpm --filter @nest-boot/project-manager dev
```

Open `http://localhost:3000` and check verification emails in [Mailpit](http://localhost:38025).
Create a workspace to try **Issues** and **Projects**. Workspace pages use the slug in
the URL and the `x-workspace` header. The API also accepts a workspace ID in this
header. For file imports, bulk operations and scheduled jobs, [start the workers](#bulk-operations-and-workers)
in a second terminal.

The `nestBoot()` Vite plugin loads `src/main.ts`
on demand and reloads Nest after backend edits. Vite handles frontend HMR
and runs GraphQL Codegen at startup, when `schema.gql` changes, and when you
add or edit files containing GraphQL operations under `web/`. After deleting
an operation file, run `pnpm codegen` in the application directory to refresh
`web/gql/` immediately or wait for the next generation.
The `tanstackStart()` plugin connects the client-rendered UI to Nest. Static files take priority, followed by
Nest routes and then the TanStack Start handler.

Keep client mutation names resource-first. The project form declares
`mutation ProjectUpdate` with `ProjectUpdateInput` and calls
`const [projectUpdate] = useMutation(projectUpdateMutation, { context })`.

## Translations

Nest, the browser and the translation CLI share [i18n.ts](i18n.ts) and the public
catalogs in `locales/{en,zh}/<namespace>.json`. Choose a namespace by the owner
of the wording and where it must be loaded. Use a nested group for a new workflow
inside an existing domain.

| Owner                       | Namespaces                                          | Examples                                                                                                         |
| --------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Application shell           | `common`                                            | Shared actions, fields, pagination and query states. Use `common:field.due_date` for the editor and sort menu.   |
| Authentication and identity | `auth`, `user`, `admin`, `api-key`, `permission`    | `auth:password_reset.send_link`, `user:menu.logout` and `api-key:title`                                          |
| Workspace                   | `workspace`, `workspace-member`                     | `workspace:settings.title`, `workspace:switcher.retry` and `workspace-member:invite.title`                       |
| Work tracking               | `issue`, `project`, `cycle`                         | `issue:estimate.points`, `project:list.search` and `cycle:automation.started`                                    |
| Shared features             | `comment`, `custom-field`, `label`, `file`, `agent` | Both issue and project details use `comment:post` and `custom-field:required`.                                   |
| Installed components        | `thread-ui`                                         | Preserve registry keys such as `thread-ui:dataFilter.ascending`. Keep application sort fields in `common:field`. |

Use singular kebab-case filenames and lower snake_case segments separated by dots.
Start with the meaning of the text. Follow the [field label guide](web/README.md#field-labels)
when naming form controls, columns and filters. Navigation links can reuse the destination's
title. An action shared across screens can use `common:trash.move`. Keep
`issue:trash.description` and `project:trash.description` separate because the
consequences differ. Translate complete sentences, including links via `Trans`.
Use `count` for plural selection and preserve interpolation names across languages.

The browser starts with `common`. Load additional namespaces in the nearest route
layout before synchronous route metadata reads them. Nest preloads `common` and
`project` in both languages. Register any new server namespace in
`I18nModule.forRoot()` in `src/app/app.module.ts`.
Prefer literal keys. Invitation status keys retain enum spelling and permission
keys come from `getPermissionOption`. Keep their exact dynamic keys in
[i18next.config.ts](i18next.config.ts) synchronized with generated GraphQL values.

Run `pnpm i18next:check` for the same lint, status and non-writing extraction checks
as `pnpm lint`. Preservation keeps existing dynamic messages during extraction.
Run `pnpm test:web:unit web/lib/i18n.spec.ts web/lib/permissions.spec.ts` to verify
the actual labels for invitation states and permissions in both catalogs.
Review `pnpm exec i18next-cli status --unused` before removing keys.
After a rename, verify both languages on a direct visit and after switching languages.

### Chinese terminology

| Concept                          | Preferred wording                |
| -------------------------------- | -------------------------------- |
| Workspace, account, API key      | 工作区、账号、API 密钥           |
| Issue, project, cycle            | 任务、项目、迭代                 |
| Job                              | 作业                             |
| Backlog, Todo, Triage            | 待规划、待处理、分诊             |
| Due date, project target date    | 截止日期、目标日期               |
| Trash, archive                   | 回收站、归档                     |
| Estimate, settings, value, unset | 故事点、故事点设置、3 点、未估算 |

Keep zero distinct from an unset estimate. Preserve size labels such as `XL` and
workspace-defined status names.

## Production

`pnpm --filter @nest-boot/project-manager build` runs Vite and checks
the server and web TypeScript projects. Vite writes the HTTP entry to
`dist/server/server.js` and browser assets to `dist/client/`. The `nestBoot()`
plugin builds `src/cli.ts` as `dist/cli.js`, including the
[generated migration index](src/database/migrations/index.ts).
Only the CLI imports migration classes. Commit the regenerated index with
each new migration and rebuild the CLI.
MikroORM uses explicit entity metadata, so the image needs no application
source or TypeScript declarations. Deploy `dist/` and `locales/` side by side with
`package.json` and production dependencies. Start the server and CLI from that directory.

From the application directory, set `NODE_ENV=production`, configure the external
services and run `node dist/cli.js database migration up`. Start the HTTP
server with `node dist/server/server.js`. The [Dockerfile](Dockerfile) uses
the same entry and listens on port 3000. The image includes `nb` on `PATH` so you can run
`nb database migration up` in a container. Build it from the repository root.

```bash
docker build -f apps/project-manager/Dockerfile -t nest-boot-project-manager .
```

## HTTP routes

| Service            | Path                     |
| ------------------ | ------------------------ |
| Better Auth        | `/api/auth`              |
| GraphQL            | `/api/graphql`           |
| Workspace MCP      | `/mcp`                   |
| Agent chat         | `/agent/chat`            |
| Issue writing      | `/issues/writing`        |
| Project writing    | `/projects/writing`      |
| Health check       | `/api/health`            |
| Prometheus metrics | `/metrics`               |
| File links         | `/files/*`               |
| JWKS               | `/.well-known/jwks.json` |

The configured `AuthModule` provides
all authentication, session, user, workspace, member, invitation and API-key
operations, with cookie sessions and Service authorization preserved.
Nest and the web UI share an origin without a global prefix. Better Auth uses
`/api/auth`. The web router handles `/` and `/auth/login`. Discovery, JWKS and
file links use `/.well-known/` and `/files/`.
Entities, connections, enums and resolvers live in `packages/auth/src` and use
concrete class references. Both the runtime ORM configuration and the migration
CLI register `entities` imported from `@nest-boot/auth`. The example configures
abilities and delivery callbacks; it does not redeclare authentication entities.

Workspace invitations are delivered through `workspace.sendWorkspaceInvitationEmail`;
the example sends acceptance links with the globally configured Mailer.

## Workspace OAuth

Set `APP_URL` and `AUTH_URL` to the same origin. The only OAuth resource is `${APP_URL}/mcp`, registered automatically by `MastraMcpModule`. Use a session or an appropriate API key for GraphQL and Agent requests. Use a CIMD client or a pre-registered public client with PKCE (S256). Dynamic registration is disabled. The example accepts HTTPS and loopback HTTP callbacks. Request `resource=${APP_URL}/mcp` and the scopes needed by the client. For example, request `issue:read issue-status:read` to list issues and statuses. Use `issue:write` in place of `issue:read` to also edit issues. Request `offline_access` for refresh tokens. The default scope is `issue:read`. Sign in and select a workspace at `/oauth/consent`.

MCP uses opaque OAuth access tokens (`oat_`) that expire after 15 minutes and rotating refresh tokens (`ort_`). The server looks up the access token by digest and checks the client, consent, scopes and current workspace membership. OAuth requests ignore workspace headers and cookies. Clients using the previous JWT access tokens or unprefixed refresh tokens must authorize again.

## Workspace MCP

The example uses `MastraMcpModule.forRootAsync()` from `@nest-boot/mastra-mcp` to inject selected tool providers and pass the instance array directly as `tools`. Each tool is published under its own ID. Deletion tools remain private. Connect a Streamable HTTP client to `${APP_URL}/mcp`. Use that complete endpoint URL as the OAuth resource. The module registers the endpoint automatically and inherits the OAuth provider’s permissions and token lifetimes. The server checks the caller's CASL permissions on each request. Use the tool names returned by `tools/list`, such as `count_issues`. The URL is the same for all workspaces.

The bundled [project-manager skill](mastra/skills/project-manager/SKILL.md) covers issue triage, project planning, progress reports, and file imports.

Place each static MCP skill in `mastra/skills/<name>/SKILL.md` under the application root. Start the server from that root so the read-only filesystem resolves `./mastra/skills`. The Docker image includes this directory. All authenticated MCP callers across workspaces can read published skills and their supporting files. Keep workspace-specific data and secrets out of this directory.

For an API key, send `Authorization: Bearer <key>` and `x-workspace: <uuid-or-slug>`. Browser session cookies alone cannot authorize MCP requests.

## Workspace resource permissions

`currentUser.workspaces` lists the signed-in user's active memberships. Top-level `workspaces` requires `admin.workspace:read`. Use `workspace:update` for the selected workspace’s metadata and `admin.workspace:update` for platform edits. Neither grant authorizes business operations.

| Resource                                                              | Member      | Workspace admin and owner |
| --------------------------------------------------------------------- | ----------- | ------------------------- |
| `issue`, `project`, `issue-comment`, `project-comment`, `agent-skill` | read, write | read, write, manage       |
| `issue-label`, `project-label`, `workspace-file`                      | read, write | read, write               |
| `issue-status`, `project-status`, `cycle`                             | read        | read, write               |
| `issue-history`, `project-history`                                    | read        | read                      |

Each business `:write` grant includes `:read` for that resource. A key with only `issue-status:write` can list and edit issue statuses. Toggling triage also requires `cycle:write` to update workspace settings. Editing projects, changing project statuses and enabling cycles require separate grants. Use `:manage` for additional operations on the same resource, including custom field definitions, permanent issue deletion, comment moderation and shared skills.

API keys can request individual grants within the issuer’s ceiling. OAuth clients can request the member permissions. To query `Issue.project`, request both `issue:read` and `project:read`.

## Files and Markdown images

Call `temporaryFileUploadCreate(input: [{ name, mimeType, fileSize }])`
with an authenticated session or API key. For each result, POST a multipart form to `url`
with all the returned `fields`, followed by the file in the `file` field.
The mutation applies Storage's default MIME type and size limits.
The upload form and `resourceUrl` expire one day after signing.
Call `workspaceFileCreate(input: { originalSource: resourceUrl, filename })` to create a
workspace file, or supply a supported external HTTP(S) file URL as `originalSource`.
Use `currentWorkspace { files(first: ...) file(id: ...) }` to browse the workspace file library.
Select `WorkspaceFile.used` to check for references. List unused files with `filter: { used: false }` or `query: "used:false"`.

The agent tool `list_files({ query: "release", mimeType: "text/plain", used: false })` lists unused plain text files in the current workspace whose filenames contain the word `release`, such as `Project Release notes.txt`. It passes `query` directly to the connection for full-text search. A name like `release.txt` can form a single token. Quote it as `query: '"release.txt"'`. The MIME type must match exactly. Omit `used` to include both linked and unlinked files. Pass `nextCursor` as `after` with the same filters for the next page.

`workspaceFileUpdate` changes the filename or alternative text. `workspaceFileDelete` sets the file status to `DELETING` and returns the file ID once the transaction commits. Deleted files immediately disappear from file lists and attachments. Markdown serves missing images at `/files/404`.
Request roles can only update active files. Deleting a workspace sets its files’ `workspace_id` foreign key to null. The hourly queue worker deletes marked and orphaned files from S3, along with pending uploads abandoned for 24 hours. After S3 confirms deletion, the worker deletes the file row and PostgreSQL cascades the deletion to its references. Failed cleanup is retried. Previously issued download links can still serve the object until they expire or cleanup succeeds.
Wait for `currentWorkspace { file(id: $id) { status url } }` to return `READY` before using the file.

### Markdown images

Insert the signed URL into an image in `Issue.description`, `Project.description`, `IssueComment.body` or `ProjectComment.body`.
Use `Issue.descriptionFiles`, `Project.descriptionFiles`, `IssueComment.bodyFiles` or `ProjectComment.bodyFiles` to page through the images.
`FileMarkdownService` synchronizes `IssueDescriptionFile`, `ProjectDescriptionFile`, `IssueCommentBodyFile` and `ProjectCommentBodyFile` references
in the same transaction as the Markdown write. Omitting a description preserves
its references. Setting it to null clears them.

### Independent attachments

Use `issueAttachmentCreate(input: { issueId, fileId })` or
`projectAttachmentCreate(input: { projectId, fileId })` to attach a workspace file of any supported type.
The parent must be editable. Repeating the same operation returns the existing attachment.
Query `attachments(first: 10) { edges { node { id file { id filename url } } } }`
on an issue or project to retrieve attachments, newest first.
Pass the attachment ID to `issueAttachmentDelete(id: ...)` or `projectAttachmentDelete(id: ...)`
to remove the link. The file stays in the workspace library.
The same file can be both an attachment and a Markdown image. Editing Markdown only changes image references.

### Storage and cleanup

The file ID is the UUIDv7 in the permanent Storage key
`files/YYYY/MM/DD/<id>.<ext>`. Markdown stores the download address without its query or fragment. GraphQL resolves
`WorkspaceFile.url`, `Issue.description`, `Project.description`, `IssueComment.body` and `ProjectComment.body` with 24-hour JWT download URLs at
`/files/*?token=…` for authorized images.
Nest serves `/files/` directly on the same origin as the web application.
`FileModule` verifies the JWT and redirects to a presigned S3 URL that expires with
the JWT. Both responses use `Cache-Control: no-store`. The S3 endpoint must
be reachable by the client. The NestJS backend serves the public keys at `/.well-known/jwks.json`. The JWT issuer defaults to `APP_URL`.
Saving Markdown resolves images by storage key in the current workspace.
When an image is unavailable, the server saves the missing-file URL, preserves
its alternative text and omits the link. Invalid permanent paths and unpromoted
temporary uploads fail validation.
Each domain registers its reference entities through `FileModule.forFeature`.
The `used` field checks for visible links across all five tables under the caller’s row-level security policies. GraphQL batches these checks when the field is selected.
Archived and trashed resources retain their references. Hard deletes cascade to both image references and attachments.
`rustfs-init` configures the local bucket with a one-day expiration rule for
`tmp/`. In other deployments, configure the same rule for the temporary
storage prefix, including any configured storage root.

## Project members

When both project dates are present, the start date must be on or before
the target date. Updating one date validates it against the other saved date.

Both `projectCreate` and `projectUpdate` accept `leaderId` and `memberIdsToAdd`.
Use `memberIdsToRemove` on update. Each list accepts up to 100 workspace member IDs.
Only active users in the current workspace can join. Selecting a leader adds
them to the project. Clear the role with `leaderId: null`. The previous leader
stays a member unless explicitly removed. Conflicting changes fail atomically.

Membership does not grant permissions. Reading `Project.members` or editing
membership requires workspace member read access in addition to the relevant
project permission. Project history records the leader. Membership links are stored separately.

## Labels and comments

### Workspace label groups

Manage **Issue labels** and **Project labels** under workspace settings at
`/workspaces/$workspaceSlug/settings/issue-labels` and `/workspaces/$workspaceSlug/settings/project-labels`.
Each catalog has its own permissions and case-insensitive namespace across all groups.
New workspaces start with a single-select `Type` group for issue labels.
It contains Feature, Bug and Improvement. New issues start without a type.
Existing workspaces and project labels are unchanged.

Use `issueLabel` and `issueLabels` to read labels. The project catalog uses the
same operations with the `project` prefix. Read `isGroup`, `groupType`, `parent`
and the paginated `children` connection. Groups can hold up to 250 ordinary
labels. Only ordinary labels can be assigned.

- Create a group with `issueLabelCreate(input: {name: "Platform", isGroup: true})`.
  Its default mode is `SINGLE_SELECT`. Use `parentId` when creating a child.
  In the UI, typing `Platform/Web` or `Platform:Web` finds or creates the parent
  and adds the child in one transaction.
- Select labels and choose **Create group** to create a `MULTI_SELECT` group
  with `childIds`. Move labels with `issueLabelsMove(ids: ..., parentId: ...)`.
  A null parent moves them to the root. Moving labels requires update access.
- Use `issueLabelUpdate` to convert an unassigned root label into a group
  or an empty group into a label. Moving labels or switching to single select
  fails if any record would have multiple selections in that group.
- `issueLabelRetire` and `issueLabelRestore` apply to a group and all its children.
  Archived labels remain on existing records. Query `issueLabels(activeOnly: true)`
  for active entries. **Ungroup** (`issueLabelDissolve`) keeps all children and
  assignments and requires update and delete access. **Delete** (`issueLabelDelete`)
  removes the group, its children and their assignments.

Filter issues or projects by `label_group_id` to match any child in a group.
Filtering and reading assignments require label read access. Use **Label column**
to display matching labels from one group in the list. The URL retains the
selected column. Each record appears once, even with multiple matching labels.

### Assignments

Native many-to-many collections use `issue_label_assignment` (`issue_id`, `label_id`), `project_label_assignment` (`project_id`, `label_id`) and `project_member` (`project_id`, `member_id`). Each pair forms the primary key. The join tables have no workspace column or RLS. Services validate both endpoints against the authenticated workspace before linking them. Direct writes to these tables bypass that check.

Read assignments through `Issue.labels` or `Project.labels`, or request `labelIds`
for IDs only. Adding one child of a single-select group replaces the previous
selection. Adding two siblings in a single request fails atomically.
Pass `labelIdsToAdd` to `issueCreate` or `projectCreate`. Both `issueUpdate`
and `projectUpdate` accept `labelIdsToAdd` and `labelIdsToRemove` in one transaction.
Omitting either list or passing `[]` skips that operation. To clear all assignments, pass their IDs in `labelIdsToRemove`. Repeated IDs are ignored.
Conflicting changes or more than 100 resulting labels fail the whole mutation.

### Comments

Read root comments through `Issue.comments` or `Project.comments`. Use
`hasChildren` to show the expand button and page through `children` on demand.
Use `issueCommentCreate`, `issueCommentUpdate`, `issueCommentDelete` or the
corresponding `projectComment*` mutations.

Pass the target comment’s ID as `parentId` on creation. Replies must belong to
the same issue or project in the current workspace. Replies to level three
share the target’s `parent`. Deleting a comment promotes its children one
level and preserves other authors’ replies.

Grant `issue-comment:write` or `project-comment:write` to post comments and
edit or delete your own. Deleting another member’s comment requires the
corresponding `:manage` permission. Replace old `comment:*` grants on API keys
and integrations with the specific resources they need.

## Custom fields

Each workspace can define fields for `ISSUE` and `PROJECT` with
`customFieldDefinitionCreate`. Keys are scoped to the workspace and owner type.
List definitions with `customFieldDefinitions(ownerType: ISSUE, first: 50)`. Use the required `ownerType` argument to select the resource type within the current workspace.
Pass optional conditions on `key`, `name`, `type`, `created_at`, and `updated_at` together in `filter`, for example `filter: { key: "estimate", type: "INTEGER" }`. The standard connection `query` argument also supports text search by key or name.
Read definitions from `edges.node` and pass `pageInfo.endCursor` as `after` for the next page. The default order is position, then ID.
Creating, updating, and deleting a definition requires `manage` on its owner
resource type in the selected workspace. The grant must cover all records and fields
of that type. A higher-priority restriction on `manage` prevents definition changes.
The example grants `issue:manage` and `project:manage` to workspace owners and admins by default.
Field definitions accept nullable `readRoles` and `writeRoles` lists of `WorkspaceRole`.
Omitting a list on update preserves it, `null` clears the role restriction, and `[]` grants no roles.
Only currently registered roles appear in these lists or grant access. Removing the last listed role leaves an empty list. Registering the same role name again restores its stored grants.
When both lists are set, `writeRoles` must be a subset of `readRoles` after applying the patch.
Reading a value requires read access to the resource instance and a matching role when `readRoles` is set.
Setting or clearing a value also requires create or update access to that instance and a matching role when `writeRoles` is set.
For example, `writeRoles: [OWNER, ADMIN]` allows other members to read the value.
An unreadable value resolves to `null`. A denied write rejects the entire mutation.
Required fields use `null` for both role lists so service accounts granted both read and create access to the resource can initialize them. Required text and list fields need a nonempty value. Numeric zero and boolean false are valid.
For `TEXT` and `TEXT_LIST`, choose either `options` for a dropdown or `regex` for free-text input. Supplying both rejects the definition.
The Issue and Project creation forms load the selected workspace’s definitions and submit the supplied values with the resource.

Pass `customFields: [{ key, value }]` on the resource’s create or update mutation.
Updates patch the supplied keys. Omit the list to keep existing values, or pass
`value: null` to clear an optional field. Read a value with `customField(key: ...)`
or several values with `customFields(keys: ...)`. Both check read access to the
specific resource in the selected workspace and apply each field definition’s role policy.
Deleting a definition marks it with `trashedAt` and immediately hides its values.
The same key can be reused immediately. The hourly worker removes values by the old
definition ID, including values on soft-deleted owners, then deletes the definition.
PostgreSQL enforces the worker role’s permissions and row-level security policies.
The worker needs access to deleted definitions and every matching owner row.
Removing an owner from `CustomFieldModule.forFeature([...])` (such as `CustomFieldModule.forFeature([Issue])` in `IssueModule` or `CustomFieldModule.forFeature([Project])` in `ProjectModule`) pauses cleanup for that owner type. Registering
it again resumes cleanup. When permanently retiring an owner type, clean up its
definitions and values in the application migration.
Batch reads charge one point per requested key (at least one point for an empty list),
plus the cost of selected child fields.

Field limits follow [Shopify metafield limits](https://shopify.dev/docs/apps/build/metafields/metafield-limits).
Text fields accept 64 KiB of UTF-8, URLs 2 KiB, and serialized JSON 128 KiB. JSON fields allow up to 32 nested objects or arrays, counting the root container as level 1. Write individual values as GraphQL `String`: send text, dates and URLs directly, numbers and booleans in their JSON spelling (for example `"0"` and `"false"`), and JSON, money and lists as JSON-encoded strings. On reads, select `jsonValue` to get the typed value. For example, a text field returns a plain string, and a boolean field returns `true` or `false`. An unset field returns `jsonValue: null`.
A JSON number must round-trip through the API without changing its decimal value. Send precision-sensitive numbers as JSON strings when necessary.
Lists allow up to 128 items and 2 MiB of UTF-8 JSON input, with the scalar limit applied to each item.
Integers use JavaScript’s safe integer range. Decimal fields use JSON numbers with at most
13 integer digits and 9 fractional digits, subject to JavaScript number precision.

## Workspace assistant

Open **Workspace assistant** from the workspace sidebar. `src/app/agent` runs the
Mastra agent and streams responses with AI SDK v7. Its tools use the same
workspace and permissions as the GraphQL operations.

- Issues can be listed in the workspace or by project, counted, fetched, created,
  edited, archived, moved to the trash, and restored.
- Projects can be listed, counted, fetched, created, moved to the trash, and
  restored.
- Issue and project statuses can be listed for the current workspace.
- Use `list_issue_labels` or `list_project_labels` to find labels for the workspace or a single issue or project. Pass label IDs to `update_issue` or `update_project` to change assignments.

[MainAgent](src/app/agent/agents/main.agent.ts) handles chat and delegates reviews to
[TriageAgent](src/app/triage/agents/triage.agent.ts) through `review_triage`.
Try “Review the ready inbox and check #42 for duplicates.” The reviewer uses
read tools allowed by the caller, runs without its own conversation, and can
suggest an existing project, labels or assignee with supporting issue numbers.
Use `triage: READY` or `triage: SNOOZED` with `list_issues` and `count_issues`
to query the same queues as the inbox.

For an explicit decision such as “Accept #42”, the main agent has a separate
`triage_issue` tool that requires `issue:write` and calls the same service as
`issueTriage`. Review is on demand. Submitting an issue does not invoke a model.

The assistant defaults to `google/gemini-4-hydrogen`. To use another model,
set `AGENT_MODEL` to a Mastra model ID such as `openai/gpt-4.1-mini` or
`anthropic/claude-sonnet-4-6`. Set the selected provider's API key.
For a custom endpoint, also set `OPENAI_BASE_URL`,
`ANTHROPIC_BASE_URL`, or `GOOGLE_BASE_URL` as appropriate. OpenAI models use
the Responses API, Anthropic models use Messages, and Google models use the
Gemini API.
Mastra's default store for infrastructure such as observability uses
`MASTRA_DATABASE_URL` when set and falls back to `DATABASE_URL`. Its connection
role needs permission to create tables in the `mastra` schema.
The main agent persists conversations, messages, and working memory
through MikroORM in `agent_conversation`, `agent_message`, and `agent_memory`
in the application database. Conversation, message, and memory resource IDs use
UUIDv7. Each user has one memory resource per workspace. Sessions and user API keys
for that user share conversation history and working memory.
Workspace and system API keys cannot access chat or conversations.

`POST /issues/writing` and `POST /projects/writing` accept a selected passage
(`text`) and an `action` of `POLISH`, `REWRITE` or `CONTINUE`. The passage and
suggestion limits are 20,000 characters for issues and 5,000 for projects.
Each endpoint requires workspace assistant access and update permission for
the corresponding resource. The AI SDK UI message stream previews the edit
without opening a conversation or saving the description.

```bash
curl -Ni http://localhost:3000/agent/chat \
  -H "Authorization: Bearer $USER_API_KEY" \
  -H "X-Workspace: $WORKSPACE_SLUG" \
  -H 'Content-Type: application/json' \
  --data '{"messages":[{"id":"message-1","role":"user","parts":[{"type":"text","text":"Create a project named Release readiness."}]}]}'
```

The current credential determines which tools the agent can use.
For example, `PROJECT__READ` enables project queries and `PROJECT__WRITE` enables both queries and mutations. Add `PROJECT_STATUS__READ` for status lookups. The response is an AI SDK UI message stream
with text and `data-issue-created` or `data-project-created` events for saved
resources. Read the `X-Agent-Thread-Id` response header and send it as
`memory.thread` with the next user text message to continue the conversation.
The Nest controller uses Mastra's `handleChatStream()` and accepts the
single-message request format used by `chatRoute()` with memory enabled.

- GraphQL `agentConversations(first: 20, after: ...)` lists the caller's
  conversations in the current workspace. `agentConversationCreate` creates an
  empty conversation.
- `AgentConversation.messages(last: 40)` returns the latest visible messages in
  chronological order. Pass `pageInfo.startCursor` as `before` to load older
  messages when `pageInfo.hasPreviousPage` is true.
- Mastra recalls recent context from the selected thread with an 8,000-token
  prompt budget for trimming old messages. Working memory can retain preferences
  such as issue-writing style across the user's conversations in that workspace.

The model receives the prompt, recalled context, and workspace data returned by
the tools. The example uses Mastra's
[message history](https://mastra.ai/docs/memory/message-history) and
[working memory](https://mastra.ai/docs/memory/working-memory).

### Agent skills

Use the `agentSkills` connection or `agentSkill(id: ...)` to read skills, and
`agentSkillCreate`, `agentSkillUpdate`, or `agentSkillDelete` to manage them.
The `x-workspace` value scopes these operations. Each skill has a slug-style
`name`, a display `title`, a discovery `description`, and Markdown `instructions`.

`Workspace.agentSkills` lists shared skills and `WorkspaceMember.agentSkills`
lists a member's personal skills. A personal skill is visible to that member.
The nullable `member` field identifies the member for personal skills.
Deleting a member cascades to their skills.

Skills are personal by default. Pass `shared: true` on creation to share the
skill with the workspace. Pass `shared` on update to change the skill's scope.
Use `agent-skill:write` for personal skills and `agent-skill:manage` to share skills or edit shared ones. The assistant loads visible skills for each chat
request and prefers a personal skill when names overlap.

`AgentSkill`, `Issue`, and `Project` expose nullable `createdBy` and `lastModifiedBy`
fields. They resolve to the workspace membership that performed the operation
when that membership is available to the caller.

## Commands

`src/cli.ts` passes `AppModule`, `DatabaseModule.forFeature({ migrations })` and
`ReplModule` to `CommandFactory.run()`. Only the CLI loads the REPL.
Run `pnpm nb repl` from the application directory. In development,
`nb` loads `src/cli.ts` directly. With `NODE_ENV=production`, it prefers the built
`dist/cli.js`. Enter `.exit` to close the session.

```bash
pnpm --filter @nest-boot/project-manager nb --help
pnpm --filter @nest-boot/project-manager nb database migration up
pnpm --filter @nest-boot/project-manager nb database migration check
```

Set `NODE_ENV=production` in a compiled deployment. GraphQL builds its schema
in memory so the application directory can stay read-only. Development still
writes `schema.gql` for the web client's code generator. Use the same commands
through `nb` or run the compiled entry directly.

```bash
pnpm --filter @nest-boot/project-manager build
cd apps/project-manager
export NODE_ENV=production
node dist/cli.js database migration up
node dist/cli.js database migration check
node dist/cli.js repl
```

The entire REPL session shares one `command` request context. The CLI uses the
HTTP application's PostgreSQL configuration and closes application resources on exit.

## Issue and project history

Use `Issue.history` or `Project.history` to page through snapshots in the current workspace. The default order is newest first, with the snapshot ID breaking timestamp ties. Pass the last edge’s cursor as `after` to continue.

```graphql
query IssueHistoryPage($id: ID!, $after: String) {
  issue(id: $id) {
    history(first: 10, after: $after) {
      edges {
        cursor
        node {
          id
          createdAt
          actor {
            id
            name
          }
          changedFields
          customField(key: "estimate") {
            definitionId
            jsonValue
          }
          title
          priority
          statusId
        }
      }
      pageInfo {
        hasNextPage
      }
    }
  }
}
```

```graphql
query ProjectHistoryPage($id: ID!, $after: String) {
  project(id: $id) {
    history(first: 10, after: $after) {
      edges {
        cursor
        node {
          id
          createdAt
          actor {
            id
            name
          }
          changedFields
          customFields(keys: ["budget", "size"]) {
            key
            jsonValue
          }
          name
          description
          startDate
          targetDate
          priority
          statusId
        }
      }
      pageInfo {
        hasNextPage
      }
    }
  }
}
```

| Field             | Parent access    | History permission     |
| ----------------- | ---------------- | ---------------------- |
| `Issue.history`   | Read the issue   | `issue-history:read`   |
| `Project.history` | Read the project | `project-history:read` |

The history services check CASL `read` on the corresponding history entity. Management permissions alone grant no history access. Member references such as `actor` resolve to null when unavailable or hidden. Each snapshot links to the current `issue` or `project`.

Both history types implement `HasCustomFields`. Use `customField(key:)` or `customFields(keys:)` with the **current** keys and read permissions. A renamed key resolves to the recorded value by definition ID. Unknown, deleted or unreadable keys return `null`. A readable field with no recorded value returns a field object with `jsonValue: null`, including when a deleted key has been reused for a new definition. Batch results preserve key order and duplicates.

On creation, `changedFields` lists all tracked properties. On update, it lists only tracked properties in the current MikroORM change set. Each snapshot still contains the full persisted state of the tracked properties. Label assignments and direct SQL updates do not produce snapshots. Moving an issue or project to the trash preserves its history. Permanent deletion removes its snapshots. The API offers no separate snapshot update or delete mutation.

## Issue estimates

In **Workspace settings → Issue estimates**, choose a scale with `cycle:write`.
Estimates work independently of the cycle schedule. Query
`currentWorkspace { settings { issueEstimationType issueEstimationScale issueEstimationAllowZero issueEstimationExtended defaultIssueEstimate } }`
with `cycle:read`. The numeric choices come from `issueEstimationScale`.

| `issueEstimationType` | Standard choices            | Extra choices with `issueEstimationExtended` |
| --------------------- | --------------------------- | -------------------------------------------- |
| `NOT_USED` (default)  | Hidden, cycles count issues | —                                            |
| `LINEAR`              | 1, 2, 3, 4, 5               | 6, 7                                         |
| `FIBONACCI`           | 1, 2, 3, 5, 8               | 13, 21                                       |
| `EXPONENTIAL`         | 1, 2, 4, 8, 16              | 32, 64                                       |
| `T_SHIRT`             | XS, S, M, L, XL             | XXL, XXXL                                    |

T-shirt sizes use Fibonacci values. Send integers from 0 through 64 in
`issueCreate` and `issueUpdate`. The server picks the nearest available level,
rounding ties up. Disabled estimation preserves the supplied integer. Changing
the scale leaves stored values untouched until the next `issueUpdate`. Even
a title-only edit rounds an existing estimate to the current scale. An old
zero becomes the lowest available level if zero is now disabled. Send
`null` to clear the estimate. The optional `issueEstimationAllowZero`
setting permits explicit zero, which never adds points. `defaultIssueEstimate`
controls whether unestimated issues add one point (default) or zero.

In Chinese, use `故事点` for the field and sort option and `故事点设置` for
the settings section. Show `未估算` for an unset value, `0 点` for an explicit
zero and `3 点` for a numeric estimate. T-shirt sizes keep their size labels.
Cycle capacity uses `点` when estimation is enabled and `个任务` otherwise.

## Workspace cycles

See the [cycle decision tables](CYCLES.md) for Linear observations, scheduling rules and deliberate differences.

Open **Settings → Workflows → Cycle settings** or follow the **Cycle settings**
link on the Cycles page. Owners and admins can enable one repeating schedule
per workspace. Members with only `cycle:read` can inspect the settings.
The issue editor previews automatic assignments as you change the status.

Turn on **Enable cycles**, then choose the duration (1–8 weeks), cooldown,
start day and number of upcoming cycles. Choose **Specific date** under
**Cycle start** to start today or within the next 365 days in the workspace
time zone. The first date sets the weekday for subsequent cycles. The default
schedule keeps two upcoming cycles, including the first if it starts in the future.
Save the schedule and assignment rules together. Turning off scheduling
keeps the existing rules visible and disabled. Only the disable flag is
submitted when you confirm the change.

Read `currentWorkspace { settings { cyclesEnabled cycleDuration cycleStartDay
cycleCooldownTime upcomingCycleCount } }` with `cycle:read`. A workspace
without saved settings returns defaults without creating a database row.
Use `workspaceSettingsUpdate` with `cycle:write` to change individual values.

```graphql
mutation {
  workspaceSettingsUpdate(
    input: {
      cyclesEnabled: true
      cycleDuration: 2
      cycleStartDay: 1
      cycleCooldownTime: 0
      upcomingCycleCount: 2
    }
  ) {
    settings {
      cyclesEnabled
      cycleDuration
      cycleStartDay
      cycleCooldownTime
      upcomingCycleCount
    }
  }
}
```

These are the defaults except that scheduling starts disabled. When enabling
cycles, pass either `cycleStartDay` or `firstCycleStartDate`. The latter accepts a
calendar date and can be saved together with assignment rules. The
`cyclesEnable(input: { startDate, durationWeeks })` mutation also accepts a date.
With a weekday, the first cycle starts on the selected weekday
(0 Sunday through 6 Saturday) strictly after today. Selecting today's weekday
starts the first cycle in seven days. Use **Start cycle today** to begin earlier. New cycles start on that
weekday after a break of 0–3 full weeks. Choose 1, 2, 3, 4, 6, 8, 10, 12 or 15
upcoming cycles. Reducing the count removes trailing cycles up to the last
one with assigned issues. Changing the duration or break recalculates the
active end date and future dates in place. A weekday-only change leaves
existing dates intact. Disabling cycles closes the current
period immediately and removes future periods. Their issues become unscheduled.
Past cycles and their assignments stay available. Re-enabling continues the
numbering after the last retained cycle. A weekday restart also skips today. To resume immediately, pass today's date explicitly to
`cyclesEnable`. The new cycle starts at the previous closing instant.

### Manage a cycle

Select a cycle and open **Cycle actions** with `cycle:write`. Moving or
detaching existing issues also requires permission to update those issues.
The issue’s project is independent of its cycle and stays unchanged.

- **Edit cycle** uses `cycleUpdate(id, input)`. Set or clear `name` and
  `description` on any cycle. Numbered names such as **Release 009** or
  **Sprint-01** continue on later unnamed cycles and names in the same
  series. Other names are skipped without consuming a number. Renaming preserves
  `Cycle.number`. Upcoming cycles accept both dates. An active cycle
  accepts a new `endDate` from today onward. An upcoming cycle can
  start today or later. Its new start must be at least two calendar days
  after the previous start. Extending its end can shorten the next cycle to
  one day. Shortening a cycle leaves a gap. The original scheduled
  `durationWeeks` stays intact. Use the dates for the actual interval.
- **Shift cycles** uses `cycleShiftAll(input: { id, daysToShift })`. Move an
  upcoming cycle and every subsequent one by up to 365 calendar days in
  either direction. The first shifted cycle must start today or later
  and after the previous cycle ends. The weekly start day follows the shift.
- **Archive cycle** uses `cycleArchive(id)`. It unschedules the issues,
  preserves their statuses and removes the cycle from the default list.
  Archiving leaves a gap. Starting a cycle early consumes a future slot.
  Saving unrelated settings leaves the schedule unchanged.
  Changing the upcoming count rebuilds the schedule,
  including when all periods were archived.
  The hourly worker replenishes future periods at a scheduled start or
  when the last remaining period ends. New numbers skip archived cycles.
  Use `cycles(includeArchived: true)` to include archived periods.
- **End cycle today** uses `cycleEndToday(id)`. Work stays in this cycle
  through the end of the workspace day. The next start date stays fixed.
- **Start cycle today** uses `cycleStartToday(id)` for the next cycle only.
  It closes the active cycle or ends the break immediately, moves unfinished
  work forward, and keeps the newly started cycle’s original end date.
  It is unavailable if a cycle already started on the same workspace day.

Query `isActive`, `isFuture`, `isPast`, `isNext` and `isPrevious` on
`Cycle` for workspace-local status across pages.

Read `currentWorkspace { activeCycle { id } cycles(first: 20) { edges { node { id } } } }`
with `cycle:read`. The active cycle is null before the first period, during
cooldown and while scheduling is disabled. The root `cycles(first: 20)` query
remains available. Each cycle has a
workspace-local `number`, inclusive calendar dates `startDate` and `endDate`,
and absolute boundaries `startsAt` (inclusive) and `endsAt` (exclusive) based on the
workspace time zone. Recorded start and close times stay fixed. Select a period on the **Cycles** page to see
its assigned issues and completed count. Query `cycle(id)` for one period.

Progress counts completed work in full and started work at 25%. It uses
issue counts when estimation is disabled or total points are zero. With
estimates enabled, unestimated work counts for `defaultIssueEstimate`
points. Progress stays at 99.9% when all points are complete but zero-weight
issues remain open. Canceled, duplicate, archived and trashed issues are excluded. With `issue-history:read`, the graph shows
daily scope, completed and in-progress points in the workspace time zone.
The dotted target advances on weekdays. Only the active cycle appends a
live point to the graph. During cooldown the graph stops at the last
scheduled day.

Upcoming capacity uses the average completed issues or points from the last
three closed cycles under the current weighting. Without history,
the example budgets five units per active user per scheduled week. This is a
local estimate based on [Linear's member-based fallback](https://linear.app/docs/use-cycles).
It excludes service accounts and disabled members. The fallback requires
permission to read workspace members. `capacityBasedOnMembers` identifies
this estimate so the UI can distinguish it from measured throughput.

Closed reports reconstruct membership and estimates from issue history at
the exclusive end. Reports use current estimation settings and the current
workspace time zone for daily buckets. Permanent deletion removes an issue
from this history. Switch between **Assigned issues** and **Unfinished at close**
to compare current membership with the original outstanding work.
`Cycle.uncompletedIssuesUponClose` returns the current readable records
for those IDs, so links follow issues even after reassignment.

Choose a current or upcoming cycle when creating or editing an issue.
Completed and canceled issues can also target past cycles. A cycle-only
edit can assign an existing issue to a past cycle. New active work aimed
at a past cycle goes to the current or next cycle when available.
In GraphQL, pass `cycleId` to `issueCreate` or `issueUpdate`, omit it to
preserve an assignment, or pass `null` to clear it. Read `Issue.cycle` and
`IssueHistory.cycleId`. Filter `issues` and `issuesCount` by `cycle_id`,
including `{ cycle_id: { $eq: null } }` for unscheduled issues.
Members have `cycle:read` by default. API keys need it to read cycles,
filter by cycle or change assignments, in addition to the applicable issue
permissions. Enabling cycles requires `cycle:write`, which includes `cycle:read`.

### Automatic assignment

Set the following flags through `workspaceSettingsUpdate`. They apply
while scheduling is enabled. The API applies assignment rules within the
write transaction so the response already includes the resulting cycle.

| Flag                            | Default | Behavior                                                                        |
| ------------------------------- | ------- | ------------------------------------------------------------------------------- |
| `cycleIssueAutoAssignStarted`   | On      | Assign unscheduled work on entry to Started. Preserve future plans.             |
| `cycleIssueAutoAssignCompleted` | On      | Bring work completed early into the active cycle, including future assignments. |
| `cycleLockToActive`             | Off     | Assign Unstarted and Started issues to the current or next cycle.               |

The Started and Completed rules apply only when a cycle is active.
Before kickoff and during breaks they preserve the existing assignment,
including an empty one. The active requirement can schedule work in the
next cycle. With no available cycle, work remains unscheduled.

Status rules run when creating an issue or changing its status category.
Submitting the same category preserves manual choices, including an explicit
clear. Submitting Backlog with a cycle ID clears the assignment. Assigning a
cycle to a Backlog issue without sending a status moves it to Unstarted.
Changing the status back before saving preserves the original cycle or the
user's explicit selection.
Reopening a finished issue from a past cycle moves it to the current or
next cycle when scheduling is enabled. Restoring an archived active issue
keeps its existing assignment. The active requirement can place restored
unscheduled work into the current or next cycle.

Enabling the active requirement turns off the Started rule. Omit
`cycleIssueAutoAssignStarted` while the requirement is enabled. A cycle-only
update can still clear an assignment. Editing the title or estimate preserves
that choice. The issue editor sends the status only when it changes. Enabling the rule alone leaves existing
work unchanged. The rules card offers three choices for unscheduled
active issues. Omit `moveUnscheduledToBacklog` to keep them unchanged, pass
`false` to schedule them in the current or next cycle, or pass `true` to
move them to Backlog. This choice applies once when enabling the rule. Changing existing issues requires permission to update them.
Archived and trashed issues are excluded from this bulk action.

Run the [schedule worker](#archive-and-trash) alongside the server.
The hourly job waits until the next cycle starts before rolling unfinished
work forward. During cooldown, work stays on the ended cycle. Issues in
Backlog or Triage at the end of a break stay there, as do completed,
canceled and duplicate issues. Archived and trashed work is skipped.
Disabling scheduling closes the current period and removes future plans.
The next actual start transfers eligible work since the preceding start
once, including after downtime or repeated restarts. A same-day restart
begins no earlier than the previous close. The worker processes each
workspace in one transaction. The recorded start prevents repeat transfers.
Each automatic rollover creates a history snapshot with a null actor.

## Archive and trash

`issueArchive(id)` records `archivedAt`. `issueDelete(id)` records `trashedAt`
and allows recovery for 30 days. `issueUnarchive(id)` restores archived issues
and issues still within the recovery period. Pass `permanentlyDelete: true`
with `issue:manage` to delete an issue immediately.

Archiving or trashing a parent also affects its descendants, including those
in other projects. Restoring the parent also restores independently archived
descendants unless their project is archived or in trash. A separate deletion
is preserved. Permanent deletion of a parent
detaches direct children without permanently deleting them.

`projectArchive(id)` requires every visible issue to be Completed, Canceled,
or Duplicate. Triage, Backlog, Unstarted, and Started issues block archiving.
`projectDelete(id)` also accepts open work. Both operations archive active
issues in the project. Only the project moves to trash on deletion.
`projectUnarchive(id)` restores archived issues, including those archived
independently, unless a parent remains archived or trashed. Project recovery
lasts 30 days.
Cleanup removes project links and preserves the issues.

Cascades check permissions on each affected issue and run in one transaction.
A denied change rolls back the whole operation.

`Issue.archivedBy` and `Issue.trashedBy` identify the workspace members
who archived or trashed the issue. Projects also expose `trashedBy`.
Restoring a resource clears its lifecycle timestamps and actor references.
Removing an acting member clears their references and retains the timestamps.

### Bulk operations and workers

The account, issue, project, workspace file and agent skill modules register
their own resolvers, jobs, processors and services. All share one `BulkQueue`
and `BulkService` for selection validation, cursor pagination and progress.
Each service supplies its authorized connection and applies the change to
each matching resource. The workspace services require a current workspace.

Run the workers alongside the API with the same `REDIS_URL` and `QUEUE_PREFIX`.
The `bulk` worker processes selected resources and the `job` worker persists Job History.
The file and schedule workers import files, dispatch outstanding imports and purge expired records.

```bash
pnpm --filter @nest-boot/project-manager nb queue start --queue file --queue schedule --queue bulk --queue job
```

For a compiled deployment, run `node dist/cli.js queue start --queue file --queue schedule --queue bulk --queue job`.
Set `QUEUE_PREFIX` to a distinct
value for each deployment that shares the same Redis database.

#### User and administrator examples

The `account-bulk` mutations use `UserBulkArgs`, `WorkspaceInvitationBulkArgs`
and `UserApiKeyBulkArgs` from Auth. Each accepts `query` and `filter`. Supply
at least one criterion. When both are present, the records must match both.
The worker evaluates the selection at execution time. These operations work
without a selected workspace.

- `userBulkBan` and `userBulkUnban` require `admin.user:read` and `admin.user:ban`.
  The worker skips the submitting user. A ban revokes active sessions. Pass
  `input` such as `{ "reason": "Account review", "expiresIn": 3600 }` or omit
  `expiresIn` for an indefinite ban. Unbanning clears the reason and expiry.
  The user must sign in again.
- `workspaceInvitationBulkAccept` and `workspaceInvitationBulkReject` require
  a signed-in user at submission. Only pending, unexpired invitations addressed
  to that user are visible. Use a filter on the invitation ID to limit acceptance
  to explicitly selected invitations.
- `userApiKeyBulkRevoke` requires `user-api-key:read` and `user-api-key:write`.
  The worker skips revoked keys and the submitting key. The owner's scope and
  the credential's permission ceiling apply to the selection and individual writes.

```graphql
mutation BanUsers($filter: UserFilter!, $input: UserBanInput) {
  userBulkBan(filter: $filter, input: $input) {
    job {
      id
    }
  }
}

mutation UnbanUsers($filter: UserFilter!) {
  userBulkUnban(filter: $filter) {
    job {
      id
    }
  }
}

mutation AcceptInvitations($filter: WorkspaceInvitationFilter!) {
  workspaceInvitationBulkAccept(filter: $filter) {
    job {
      id
    }
  }
}

mutation RejectInvitations($filter: WorkspaceInvitationFilter!) {
  workspaceInvitationBulkReject(filter: $filter) {
    job {
      id
    }
  }
}

mutation RevokePersonalKeys($query: String!, $filter: UserApiKeyFilter) {
  userApiKeyBulkRevoke(query: $query, filter: $filter) {
    job {
      id
    }
  }
}

query BatchStatus($id: ID!) {
  job(id: $id) {
    status
    progress
  }
}
```

For example, use `{ "query": "name:Retire", "filter": { "revoked_at": null } }`
with `RevokePersonalKeys`. Poll `BatchStatus` with the returned history ID.

#### Workspace selections

Workspace bulk mutations accept authenticated workspace requests, including API keys with
the required permissions. Issues and projects support
`BulkArchive`, `BulkUnarchive`, `BulkUpdate` and `BulkDelete`. Deletion moves them to
the trash. Files and skills use `workspaceFileBulkDelete` and `agentSkillBulkDelete`.
Supply a selection using `customViewId`, `query` or `filter`. The server intersects
the criteria and checks access at submission. It queues the effective query and
filter without reading the full list. Session jobs can outlive sign-out. Each attempt rechecks the original API key or OAuth token and fails if it has expired or been revoked. For an explicit selection, send `{ "id": { "$in": ["…"] } }` as
the filter variable. The worker reads matching records at execution time in
ascending ID order, 100 at a time, using the connection's end cursor. Each page
reflects current data, so changes to records ahead of the cursor can affect the
result. An archive-only restore excludes trashed records, even if they were
archived before deletion. Editing the saved view does not change the submitted criteria. The
worker retains workspace isolation, audit attribution and domain validation.

#### Progress and results

Bulk mutations return `job { id status progress }`. Use this same history ID to poll
`job(id: …) { id status progress }`. Workspace history requires workspace read access (`WORKSPACE__READ` for API keys). A user-backed submission also appears in the submitting user’s personal history. Either scope permits the single-record lookup. Progress is an estimated
percentage. Only multi-page selections need a count.
The worker uses the connection's existing bounded count once. When the count is
a lower bound, it estimates one count window of remaining work. Progress reaches
100 only after the last page. An operation can finish processing all rows and still
have status `FAILED` if any resource was rejected. Successful writes are retained.

Submission releases the resource list as soon as the server accepts the job.
A toast reports the outcome without a navigation action. The list checks the
submitted job for up to 15 seconds and refreshes the resources. The shared jobs
page shows all visible workspace queues and refreshes every three seconds while
the tab is visible and the current page contains unfinished work.

Filter `currentWorkspace.jobs` with `{ "queue": { "$eq": "bulk" }, "status": { "$eq": "failed" } }`.
Bulk jobs extend `BaseJob` and use `@RunAsSubmitter()` from `@nest-boot/auth/queue`. Job History stores the original business input in `payload`, and flat string metadata in `headers`. Auth captures actor and credential IDs under the `auth-` prefix. History indexes `auth-user-id` and `auth-workspace-id`. The worker reports numeric
progress and a generic failure for rejected resources without collecting per-item errors. A stalled job
fails without replaying the selection. Progress reflects the last recorded
checkpoint and some later writes may already have committed. The UI never resubmits a job.

### Linear reference for archive and trash

On 2026-11-24 we tested the Linear public GraphQL API with disposable issues,
a project, and a team. All three could be deleted directly from the active
state. Deleting an issue or project set `archivedAt` and `trashed: true`.
Deleting a team set `archivedAt` and started its 30-day recovery period.

During the recovery period, the ordinary lists omitted all three deleted
resources. The same lists with `includeArchived: true` returned them without
an ID filter, and their single-resource queries also returned them. This
observed behavior differed from the published schema description, which says
that `includeArchived` excludes deleted resources. A follow-up check on 2026-12-25 confirmed that
`issues(includeArchived: true, filter: { trashed: { eq: true } })` works.
`ProjectFilter` still rejects `trashed`. The `projects` query exposes
`includeArchived` and `includeTrashed` as list arguments.
[Public schema](https://github.com/linear/linear/blob/2ca00918e3ae699a0aa1a6b07330b433397cd201/packages/sdk/src/schema.graphql#L34313-L34336)

Linear's web client uses `POST /sync/archived_models` with
`trashOption: "trashOnly"` for the Issue and Project trash views. Team settings
uses the internal `ArchivedTeamsQuery` and selects `archivedTeams`.
[Archive loader](https://static.linear.app/client/assets/useArchivedModelsLoader.BFn4Lhjn.js)
[Request implementation](https://static.linear.app/client/assets/startup-entry.Cj814Tfh.js)
[Team settings](https://static.linear.app/client/assets/WorkspaceTeamsSettingsPages.ptAIyQyZ.js)

### Example list contract

Lists return active records by default. Both the workspace `issues` query
and `Project.issues` accept `includeArchived` and `includeTrashed`, each
defaulting to `false`. `projects` accepts both arguments as well.
An issue with both timestamps set is treated as deleted.

The trash view supplies `includeTrashed: true` and passes
`{ "trashed_at": { "$ne": null } }` as the `filter` variable. Filters narrow
the visible scope and apply before pagination. Records beyond the 30-day
recovery period are omitted from lists while they await cleanup.

## Health checks

`AppModule` sets the paths for `GET /api/health` and `/api/graphql` through
`HealthCheckModule.forRoot()` and `GraphQLModule.forRoot()`. The health response
includes the application version from `package.json` in the working directory.

`DatabaseModule` registers the existing ORM connection as `database` and initializes MikroORM's lazy
connection during startup. Runtime probes report a closed connection as unhealthy
until the application restores it; the example needs no custom indicator code.
Healthy checks return HTTP 200; a failed or timed-out check returns HTTP 503.
The endpoint is marked `@Public()`, so the health probe does not require a login.

## GraphQL logging, rate limiting, and metrics

GraphQL request logs include the operation hash, name, and type when available.
Responses with data expose estimated and actual query costs in
`extensions.cost`. The example uses the module defaults, giving each client IP
a per-process, in-memory bucket with a capacity of 2,000 points and a refill
rate of 100 points per second. Scalar and enum fields cost zero points, and each
root mutation field costs 10 points plus its selection. See [Shopify Admin API rate limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits).

Requests with a cost above 1,000 points or beyond the available budget receive
HTTP 429 with GraphQL error code `TOO_MANY_REQUESTS`. Connection lists require
exactly one of `first` or `last`. The Project Manager client explicitly requests pages
of 30 for issues, projects, and issue statuses.

`GET /metrics` exposes the default process metrics in Prometheus format. It
requires authentication through the same guard as other protected routes.

## WorkspaceMember profiles and User privacy

`WorkspaceMember.name` and `email` are independently stored workspace-visible
contact details, initialized once when joining. Display and search these fields,
not `member.user`. User profiles require self access or global user-read permission;
workspace roles and invitation access do not grant private User access.

Built-in `WorkspaceMember` owns name/email, while `Workspace.members` and `User.members`
own the inverse relations. `Workspace.features` and its enum have been removed.

The initialization migration sets up request roles and default privileges. The
schema baseline then creates entity tables, foreign-key cascades, and RLS
policies on an empty database. Application permissions are
enforced by Services and are not sent to the database. RLS retains ownership,
workspace boundaries; User reads/writes and Session reads rely on
Service authorization. User, member and system-account API keys share `api_key`,
with polymorphic `owner_type` and `owner_id` columns, stored generated owner foreign-key columns (`ON DELETE CASCADE`), and no custom owner triggers.
Deleting a user cascades to accounts, sessions (also sessions they impersonated),
personal API keys, members (and their workspace-member API keys), and sent invitations, while workspaces, other members' keys, and independent service or system accounts survive.
Deleting a workspace, workspace member, or system account likewise cascades deletion to its owned API keys, while Exclusive Arc audit actor foreign keys (`created_by_*`, `last_modified_by_*`, `revoked_by_*`) use `ON DELETE SET NULL`. Individual API keys have no single-key delete mutation; `revoke*ApiKey` permanently transitions a key to a read-only terminal state retained until its owner is deleted.
Authentication reloads the concrete owner and rejects disabled, banned, or missing
identities without updating usage timestamps.

Build the server before applying the migration baseline to an empty example database.

## Migration ownership

Entities inherit UUIDv7 IDs and millisecond-precision timestamps from the database module's `BaseEntity`. The application assigns the ID before insertion. PostgreSQL supplies the timestamps and refreshes `updated_at` on updates. GraphQL and agent tools carry IDs as UUID strings. The `file` table uses the UUIDv7 of its permanent Storage object.

Each created workspace receives its default issue statuses in the workspace
creation transaction. Issue creation increments the workspace's `IssueSequence`
row in the same transaction as the insert. The displayed number starts at
`#1`, is unique per workspace, and remains allocated after deletion.
See [Issue estimates](#issue-estimates) for scale and rounding rules.
Completing work without a recorded start leaves `startedAt` null.

Every workspace includes the reserved Duplicate status. Mark a duplicate by
selecting its original through a relation, triage or a confirmed similarity
suggestion. A related link between the two issues is replaced. Independent
attachments move to the original, with one link per file. Removing the duplicate
link restores the transferred attachments, returns the duplicate to Backlog,
clears cancellation and preserves the assigned cycle. Changing the status
manually also removes the link and keeps the selected status. Repeated RELATED links resolve to
the same relation. Reversing BLOCKS changes the direction in place, subject
to the cycle check.
Issue and Project priorities are nullable integers. Values `0` through `3`
mean Urgent, High, Medium, and Low. Omit priority on create to leave it
unset. On update, omit it to keep the current value or pass `null` to clear it.
Transitioning an issue across `IssueStatus.type` categories automatically maintains `startedAt`, `completedAt`, and `canceledAt` (recording when active work starts, when work finishes or is canceled, preserving earlier start timestamps when transitioning within active/done or from started to canceled, and clearing superseded completion/cancellation or reset timestamps).
Issues also support a same-workspace `parent` / `children` hierarchy (enforcing cycle rejection and decoupled `subIssuePosition` ordering via `subIssueMove`) and typed canonical `IssueRelation` links (`BLOCKS`, `RELATED`, and `DUPLICATE`, exposed via `relations` / `inverseRelations`, with `DUPLICATE` automatically moving the source issue to a status of type `IssueStatusType.DUPLICATE`).

**Workspace triage**

In **Workspace settings → Triage settings**, turn on **Enable triage**.
Triage starts off. Enabling it reuses the first active status of type `TRIAGE`
or creates one. Creating a status alone does not enable intake. Disabling hides
the inbox, pauses review and keeps queued issues and rules for reactivation.
From the inbox, choose **Create**, then **Send to triage** to submit a report.
Integrations using a service account with `issue:write` can submit through GraphQL by omitting `statusId`.

```graphql
mutation ReportSubmit {
  issueCreate(input: { title: "Sign-in fails on mobile" }) {
    id
    number
  }
}
```

With triage enabled, the first active triage status receives these reports.
Members creating issues still use the workspace default, as do integrations
when triage is disabled. Supplying a cycle without a status uses the configured
Unstarted status if available, otherwise the first active Unstarted status.
Explicit status choices take precedence. Selecting Backlog when creating an
issue clears the cycle.

Use `issues(first: 20, triage: READY)` and `issuesCount(triage: READY)` for
pending reviews. Use `SNOOZED` for deferred reports. Both views exclude
archived and trashed issues. Open an issue to read the description and comment.
With `issue:write`, use `issueTriage(id: $id, input: $input)` to act on an
active triage issue.

| Action      | Effect                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------- |
| `ACCEPT`    | Move to Backlog. Pass `priority` (0–3) to set it in the same request.                       |
| `DECLINE`   | Move to the first active canceled status.                                                   |
| `DUPLICATE` | Link the original with `relatedIssueId` and transfer independent attachments once per file. |
| `SNOOZE`    | Set `until` to a future date and time to defer review for the whole workspace.              |
| `UNSNOOZE`  | Return the report to the ready queue immediately.                                           |

If **Require a priority to accept issues** is on, set a priority before or
during acceptance. The same rule applies when editing an issue to move it
from triage into the workflow. Declines and duplicates need no priority.

The server checks `triageSnoozedUntil` at query time. The inbox refreshes every
30 seconds. An issue update or a new comment by someone who can edit the issue
clears the snooze early. Issue history records the deadline and status changes.

**Issue suggestions**

In **Workspace settings → Triage settings → Triage intelligence**, configure the behavior for each
suggestion type. **Suggest only** is the default. **Disabled** skips a type.
**Auto-apply** fills empty assignee and project fields and adds missing labels
and related issues. If automatic duplicate detection finds a match, the issue
is marked as a duplicate of the highest-scored original. Attachments move to
the original and the review skips all other changes. Remove the duplicate
relation to undo the transfer and return the reviewed issue to Backlog.

Open an issue inside or outside triage and choose **Generate** in **Triage suggestions**.
With automatic changes enabled, the button reads **Generate and apply**.
The page lists the affected categories before review and the actual changes
afterward. Entering triage alone does not call the model.
The [triage reviewer](#workspace-assistant) can propose assignees, projects,
labels, related issues and possible duplicates. Each recommendation has its
own score, explanation and references. **Apply** changes only the selected field
or relation. **Dismiss** accepts optional feedback and leaves the issue unchanged.
In **Suggest only** mode, compare the issues and confirm **Mark as duplicate**
to transfer attachments. Accepting a suggestion leaves the triage decision
separate unless you mark a duplicate.

When generating suggestions, pass the shared Zod schema to Mastra through
`structuredOutput` with `errorStrategy: "strict"`. Read `result.object.suggestions`.
If generation fails, keep existing suggestions. The chat review remains free-form.

`Issue.suggestions` defaults to active suggestions. Use `status` to read past
decisions. `reviewedBy` identifies the member who accepted or dismissed a
suggestion when visible. Check `autoApplied` to identify automatic decisions.
Generating again supersedes prior active suggestions after a
successful review. The [model and GraphQL operations](ISSUE-SUGGESTIONS.md)
describe permissions, stale results and concurrent edits.

In **Issue statuses**, choose **Make default** on an active Backlog or
Unstarted status. Read the effective status through `Workspace.settings.defaultIssueStatus`.
Set `defaultIssueStatusId` in `workspaceSettingsUpdate` with both `cycle:write`
and `issue-status:write`. Passing `null` restores the first active Backlog status.
Drag a status or focus its name and press Alt + Up or Down to reorder it
within its group. An explicit selection survives reordering. Choose another default before
archiving the current one.

Members with `issue-status:write` can archive and restore issue statuses with
`issueStatusArchive` and `issueStatusUnarchive`. Move active issues to another
status first and keep at least one active status per category. Triage and
Duplicate are reserved. Restoring an issue whose status was archived selects
the first active status in the same category. Both status settings pages use
`includeArchived: true` to show archived statuses separately for restoration.

Each workspace starts with one project status in each of the five lifecycle categories.
Members with `project-status:write` manage statuses from **Project statuses**. `Workspace.projectStatuses`
lists the available choices. `Project.status` is required, and omitting `statusId` when
creating a project selects the first active backlog status. Project lists and counts support
`status_id` and `status_type` filters. Archiving a status requires moving its active projects
and leaving another active status in the same category. Restoring a project whose status was
archived selects the first active status in that category.

`Project.startDate`, `Project.targetDate`, and `Issue.dueDate` use the GraphQL `Date` scalar. It accepts and returns `YYYY-MM-DD` strings, which are stored in PostgreSQL `date` columns. The Project Manager client uses the workspace time zone to choose today's date and flag overdue items.

Project labels are defined at the workspace level. Use `projectLabels` to list
them and `Project.labels` to read assignments. `label_id` filters both project lists and counts.
Deleting a project label removes its assignments.

Start with an empty PostgreSQL database. This example uses a fresh schema baseline. The CLI applies the baseline and subsequent migrations in order.

1. `Migration00000000000000` provisions request roles and default privileges.
   It is generated by `nb database migration init`.
2. The schema migration generated by `nb database migration create` builds
   all tables, indexes, triggers and row-level security policies. It creates
   the job history table with `payload` and `headers` JSONB columns, the issue
   status search index and the same-workspace default status foreign key.
3. A separate privileges migration keeps issue and project history append-only for request roles.
4. The job header migrations rebuild ownership indexes and flatten existing actor and credential IDs. Drain old jobs and history events before upgrading producers and workers together.

`database migration create` generates subsequent schema changes from metadata and the
committed `.snapshot-postgres.json` regardless of the local database name.
Only migration creation updates the snapshot. Applying or
reverting migrations leaves the source tree unchanged. Keep handwritten SQL in
dedicated migrations.
Default privileges apply only to future objects created by the same migration role
in `public`; existing tables and objects created by another role are unaffected.
ALL table privileges also include TRUNCATE, REFERENCES, and TRIGGER. RLS does not
protect against TRUNCATE; request roles must not be exposed through unrestricted
SQL execution. Both roles can execute functions and use, read and update sequences.
Review SECURITY DEFINER functions separately: function execution grants are not
restricted by table RLS, and such functions run with their owner's privileges.
Application tables declare RLS policies. Verification tokens have an
explicit deny policy for request roles. Credential fields remain excluded from
Service results and GraphQL, but are no longer blocked by database column grants.
A full rollback drops the generated tables and their trigger functions. The
initialization migration preserves the shared request roles and grants on rollback.
Request roles are shared across the PostgreSQL cluster; existing role settings
are preserved. For a migration account without `CREATEROLE` or `ADMIN OPTION`,
have an administrator create any missing request roles with `NOLOGIN NOINHERIT`
and grant both roles to the migration account before running `migration up`.
If the application connects as a different role from the migration
role, grant it membership in `anonymous` and `authenticated` separately.

```bash
pnpm --filter @nest-boot/project-manager nb database migration up
pnpm --filter @nest-boot/project-manager nb database migration create
```

## Verification

Application source files declare at most one class or top-level utility function.
Name the file after that declaration, for example `utils/trash-cutoff.util.ts`
for `trashCutoff`. Run lint after adding or moving an implementation. Each domain
uses paths such as `services/issue.service.ts` for `IssueService` and
`resolvers/project-issues.resolver.ts` for `ProjectIssuesResolver`. Standalone
GraphQL input and output classes go in `dtos/`. Entities exposed through
GraphQL stay in `entities/`. Connection classes use `dtos/<resource>.connection.ts`
and their pagination arguments use `dtos/<resource>-connection.args.ts`. Both import the same builder
result from `connections/*.connection-definition.ts`. Use relative imports within a domain and
`@/app/<domain>/.../<file>.js` across domains. Import the defining file directly.
ESLint prohibits `index.ts` files under `src/app`.
Declare entity to-one associations with `ref: true` and type them as `Ref<T>`.
Resolve fields that read the loaded parent in its resolver, such as `Issue.status`.
When a field uses another domain's query service, put its resolver in that
domain, as in `issue-status/resolvers/workspace-issue-statuses.resolver.ts`.

```bash
pnpm --filter @nest-boot/project-manager build
pnpm --filter @nest-boot/project-manager lint
pnpm --filter @nest-boot/project-manager test
```

Run the following scripts from `apps/project-manager`. Pick the smallest suite
that exercises the behavior.

| Behavior                           | Location                                         | Project              | Command                        |
| ---------------------------------- | ------------------------------------------------ | -------------------- | ------------------------------ |
| Server logic                       | Beside the implementation in `src/`              | `server-unit`        | `pnpm test:server:unit`        |
| Nest wiring and schema             | `test/integration/`                              | `server-integration` | `pnpm test:server:integration` |
| API and persistence                | `test/e2e/`                                      | `server-e2e`         | `pnpm test:server:e2e`         |
| Web logic and local lint rules     | Beside the implementation in `web/` or `eslint/` | `web-unit`           | `pnpm test:web:unit`           |
| Mounted components in Chromium     | `web/test/integration/`                          | `web-integration`    | `pnpm test:web:integration`    |
| User flows against the running app | [`web/test/e2e/`](web/test/e2e/README.md)        | Playwright           | `pnpm test:e2e`                |

`pnpm test:server` and `pnpm test:web` use `vitest.server.config.ts` and
`vitest.web.config.ts` respectively. Run `pnpm test:unit` or `pnpm test:integration`
across both. `pnpm test` also runs Playwright. `pnpm test:cov` collects Vitest
source coverage. `pnpm test:e2e:coverage` checks the functional coverage matrix.

The application’s `vitest.config.ts` groups both Vitest configs. Run
`pnpm exec vitest run` here to exercise all five projects. CI compares
`pnpm exec vitest list --filesOnly` here with
`pnpm exec vitest list --filesOnly apps/project-manager/` at the repository root.
It then combines the list with Playwright’s `web/test/e2e/**/*.spec.ts` files and checks
that each tracked spec appears exactly once.

Give each E2E scenario its own workspace and seed data. Share setup through
`test/*.fixture.ts`. Keep operations that depend on each other, such as a
failed delete and its retry, in one test. The server fixture uses a temporary
PostgreSQL database and scopes both queue prefixes to its name. Playwright
provisions its own database and waits for creation to finish before cleanup.

The web and server projects share the same file limits. ESLint counts code lines, excluding blank lines and comment-only lines. The default limit is 500. Only JavaScript and TypeScript files with `.spec`, `.spec-d`, `.test` or `.test-d` immediately before the extension get 1,000 lines. For example, `test/e2e/users.spec.ts` gets 1,000 lines, while `test/fixtures/users.fixture.ts` and `web/test/e2e/utils/start-e2e-backend.ts` get 500.

Check a file's effective rules with `pnpm exec eslint --print-config <file>`
from this directory.

Server E2E tests run an isolated, in-memory Fauxqs storage server. Tests POST
the signed multipart form returned by GraphQL, check promoted files over
HTTP, and simulate failed deletions to verify retention retries.

The Playwright launcher starts one in-memory Fauxqs S3 server on loopback
when no S3 endpoint is configured. The API and file worker run in separate
processes and share this bucket. Set `S3_ENDPOINT_URL` and the corresponding
bucket and credentials to exercise external storage.

The Project Manager client manages system keys under `/admin/api-keys` and accounts under `/admin/system-accounts`. Administrator sessions can create a key for an existing enabled account or automatically create an account using the key name and selected permissions. Account pages manage permission ceilings and enabled state. Secrets are displayed once and are kept out of browser storage and URLs.

GraphQL key queries and lifecycle mutations use scoped `UserApiKey`, `WorkspaceApiKey`, and `SystemApiKey` objects, connections, and `*ApiKeyCreateResult` payloads. Credential lists are available from `User`, `WorkspaceMember`, and `SystemAccount`, with `workspaceApiKeys` and `systemApiKeys` providing aggregates. Each key exposes its permission-checked owner relation (`user`, `member`, or `systemAccount`) and Exclusive Arc audit relations (`createdBy`, `lastModifiedBy`, `revokedBy`, alongside `lastModifiedAt`) without a generic owner union or raw `createdById` scalar.

The example enables administration, workspaces and all three API key owners in `src/app/common/constants/auth.constants.ts`. System authentication requires `features.apiKey.system.enabled`. Management APIs also require `features.admin.enabled`. API keys have no single-key delete mutation and use a permanent `revokedAt` timestamp: `revoke*ApiKey` transitions a key into a strictly read-only terminal state (`Revoked` in the client, rejecting any subsequent `update*ApiKey` call), while physical row removal occurs via `ON DELETE CASCADE` when the owning identity is deleted.

## TODO

The Linear comparison keeps three intentional product decisions.

- `Workspace` covers both workspace and team responsibilities.
- Issue and project priorities use `null` for no priority and `0` for urgent.
- Issue and project comments support three levels. Deeper replies stay at level three.

For each behavior change, add GraphQL regression tests and cover affected user flows in Playwright.

### P0 — Archive, recovery, and duplicate issues

- [x] **Project archive** — Block open work, show the reason in the UI, and archive resolved issues.
- [x] **Project trash and recovery** — Archive active issues and restore archived issues unless a parent remains inactive.
- [x] **Sub-issue lifecycle** — Cascade through nested and cross-project descendants in one authorized transaction. Respect inactive projects and independent deletions.
- [x] **Undo duplicate** — Return duplicate work to Backlog and clear cancellation while retaining the cycle. Cover manual status changes and history.

### P1 — Workflow defaults and edge cases

- [x] **Issue creation** — Default scheduled work to Unstarted. Respect the workspace default for members and route unassigned integration reports through triage when enabled.
- [x] **Status timestamps** — Preserve recorded start times and leave unknown starts empty on completion.
- [x] **Duplicate status and triage** — Reserve Duplicate for every workspace and transfer independent attachments without duplicating files.
- [x] **Relation direction** — Reuse symmetric links and reverse blocking edges while rejecting longer cycles.
- [x] **Estimates** — Apply workspace scales, zero-point rules and unestimated weights to editing and cycle reporting.
- [x] **Project editing** — Validate date ranges and cover combined leader and membership changes.
- [x] **Cycle assignment** — Separate the active-work rule from one-time scheduling or moving existing issues to Backlog.
- [x] **Cycle boundaries** — Cover explicit and weekday restarts, cooldown, daylight saving changes, and worker catch-up.
- [x] **Comment deletion** — Promote replies to preserve other authors’ comments. Keep three-level threading.
- [x] **Trash documentation** — Distinguish the two Linear filters from list arguments in the [archive comparison](#linear-reference-for-archive-and-trash).

### Completed issue foundations

- [x] **Multi-dimensional Issue filtering, sorting, and full-text search**: Extend `issueConnectionDefinition` with filters and sort fields for `status_id`, `status_type`, `assignee_id`, `project_id`, `label_id`, `priority`, `estimate`, `due_date`, `started_at`, `completed_at`, `canceled_at`, `created_by_id`, `created_at`, and `updated_at`; add PostgreSQL `tsvector` full-text search across `Issue`, `Project`, `IssueComment`, and `ProjectComment` (plus `#<number>` lookup).
- [x] **Estimation and status lifecycle timestamps**: Add `estimate` on `Issue` and automatically maintain `startedAt`, `completedAt`, and `canceledAt` when transitioning across `IssueStatus.type` categories.
- [x] **Sub-issues and issue relations**: Add self-referential `parent` / `children` hierarchy (with cycle detection and decoupled `subIssuePosition` ordering via `subIssueMove`) and typed issue relations (`BLOCKS`, `RELATED`, and `DUPLICATE` linked to `IssueStatusType.DUPLICATE`, exposed via `relations` / `inverseRelations` and supporting create, in-place update, and delete).

### P2 — Activity history and collaboration notifications

- [x] **History snapshots** — [Issue and project history](#issue-and-project-history) exposes immutable snapshots and tracked field changes.
- [ ] **Activity timeline** — Show existing issue and project history alongside comments. Capture label and relation changes, distinguish automated actions, and respect history permissions.
- [ ] **Comment resolution** — Support resolving and reopening threads on issues and projects.
- [ ] **Subscribers, `@mention` parsing, and `Inbox` notifications**: Auto-subscribe creators, assignees, commenters, and `@`-mentioned members; add workspace-scoped `Inbox` notifications (unread/read, archive, snooze) with asynchronous email delivery via `@nest-boot/queue` and `@nest-boot/mailer`.
- [ ] **Reactions** — Add emoji reactions to issue and project comments.

### P2 — Planning, cycles, and workflow management

- [x] **Cycle reporting** — Show progress, scope changes, and unfinished issues at close.
- [ ] **Status management** — Evaluate bulk reassignment before archiving an issue status and a paused project status category.
- [ ] **Issue relations** — Evaluate a SIMILAR relation alongside existing types.
- [ ] **Label lifecycle** — Support retiring and restoring labels while preserving historical assignments.

- [ ] **Expanded `Project` planning model**: Add completion progress summaries, `ProjectMilestone` associations for issues, and a `ProjectUpdate` health feed (`On track`, `At risk`, `Off track`).
- [x] **[Workspace cycles](#workspace-cycles)** use recurring `Cycle` periods (`number`, `startsAt`, `endsAt`) and an hourly `@nest-boot/schedule` job to create upcoming cycles and roll over unfinished issues.
- [ ] **`Document` knowledge base**: Add workspace- and project-scoped Markdown `Document` entities integrated with `FileModule.forFeature([DocumentFile])` for tracked file references.

### P2 — Saved views, favorites and label groups

- [x] **Saved view API** — `WorkspaceCustomView` persists search, filters, sort order and ordered visible column IDs for personal and shared views.
- [x] **Personal views** — Issue, project, file, agent skill and triage lists support switching, resetting, saving, duplicating, renaming and deleting views. The URL keeps the selected ID and the current search, filters and sort order. Issues and projects have Active, Archived and Trash presets. Files have All, In use and Unused. Skills start with All, and triage has Ready and Snoozed. Personal copies retain the scope through the archived_at or trashed_at filter. Use Display options to reorder visible columns or hide them. Changes stay in the current URL until saved. Updating or copying a view includes its column layout, including the selected label column. Paging stays outside the saved definition.
- [ ] **Sharing and favorites** — The view menu checks `share` on `WorkspaceCustomView`. No application role currently grants it. Define a sharing policy, verify visibility across members and add sidebar favorites.
- [x] **Label groups** support single and multiple selections for issue and project labels.

### Cycle follow-up

- [ ] Verify the member-based capacity estimate before the first cycle closes and the exact target curve after a scope change against [Linear Cycles](https://linear.app/docs/use-cycles).
- [ ] Add calendar export and subscription, including access revocation and time zone coverage.

### Triage follow-up

Track [Linear Triage](https://linear.app/docs/triage) separately from cycles. Keep routing within a workspace. See the [issue suggestion design](ISSUE-SUGGESTIONS.md) for the model and verified Linear behavior.

- [x] **Manual review** — Accept, decline, link a duplicate, snooze and wake on expiry, edits or comments. Test shared visibility and attachment transfer.
- [x] **Intake** — Toggle triage for the workspace, respect explicit status and cycle choices, and preserve pending reports while disabled.
- [x] **Priority** — Optionally require a priority when accepting work. `null` means unset and `0` means urgent.
- [ ] **P1 · Review tools** — Offer a reason on decline and keyboard shortcuts. Verify snooze behavior for other activity and display who snoozed a report.
- [ ] **P1 · Responsibility and rules** — Notify or rotate eligible reviewers. Apply ordered routing rules, show conflicts and record decisions in history.
- [x] **On-demand review** — Ask the workspace assistant for a read-only review and give explicit triage decisions in chat.
- [x] **P2 · [Triage Intelligence](https://linear.app/docs/triage-intelligence)** — Suggest duplicates, related issues, labels, projects and assignees with explanations. Allow manual approval or dismissal and keep manual triage usable without a model.

### P4: Realtime sync, webhooks, and Git integration

- [ ] **Realtime subscriptions / delta events**: Broadcast workspace-scoped resource changes over GraphQL Subscriptions or SSE backed by `@nest-boot/redis` Pub/Sub.
- [ ] **Structured external `Attachment` links, outbound webhooks, and Git PR automation**: Store external URL/PR metadata attachments on issues; deliver signed outbound webhooks with encrypted secrets (`@nest-boot/database-crypt`) and retry queues (`@nest-boot/queue`); process inbound GitHub/GitLab webhooks to link `#<number>` pull requests and automatically transition `IssueStatus`.
