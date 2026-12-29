# Issue suggestion design

An issue suggestion offers one change to one issue. By default a reviewer
can accept or dismiss each suggestion independently. Use **Generate** in the
**Triage suggestions** card to request a shared review. An ordinary chat review
returns text without publishing it.

For example, recommending two labels and one assignee produces three suggestions.
Two reasons for the same assignee belong to that one suggestion. Accepting one
label leaves the other label and the assignee open. Accepting an assignee does
not accept the issue into the backlog.

## What Linear establishes

| Evidence                                                                                                                                                      | Observation                                                                                                                                                                                                                                        | Limit                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Triage Intelligence](https://linear.app/docs/triage-intelligence) and [release notes](https://linear.app/changelog/2025-09-19-auto-apply-triage-suggestions) | New triage arrivals can trigger analysis. Other issues support manual analysis. Reviewers can inspect reasons and dismiss or apply suggestions. Linear supports showing, hiding or automatically applying property suggestions.                    | This app starts analysis on demand. The API does not expose the mode names.                                                                       |
| [Linear release notes for October 2, 2025](https://linear.app/changelog/2025-10-02-issue-discussion-summaries)                                                | Linear supports automatically applying both duplicate and related issue suggestions.                                                                                                                                                               | How we choose between competing suggestions is a local decision.                                                                                  |
| [Official SDK 101.1.0](https://cdn.jsdelivr.net/npm/@linear/sdk@101.1.0/dist/index-DD_M3yff.d.mts), lines 12524–12688 and 18585–18591                         | A suggestion has one type, typed target fields, a state, a state change time and an optional string dismissal reason. Each presented reason has text and references. Each reference ID belongs to the cited resource. The reason itself has no ID. | Historical declarations include internal fields. The reference type is a string. Its concrete values and the triggers for `stale` are unverified. |
| [Public API](https://linear.app/developers/graphql), 2026-12-26                                                                                               | Introspection returned only `IssueSuggestionFilter` and `IssueSuggestionCollectionFilter` for that prefix. Issue filters distinguish six target categories, including team.                                                                        | No readable suggestion object or paid AI data in the test workspace. No claim about the physical schema, regeneration policy or retention period. |

### Duplicate behavior verified separately

Two GraphQL probes on 2026-12-26 used ordinary backlog issues with triage off.
Each source had one URL attachment. In the first probe, adding `related` left
both statuses and the link unchanged. Creating `duplicate` for that pair replaced
the relation. In both probes the source changed to `duplicate` immediately.
On a later read the same attachment ID had moved to the original, which stayed
in backlog. In the second probe, removing the duplicate relation returned the
source to backlog and moved that attachment back. This tested relation writes,
not AI decisions, uploaded files or colliding URLs.

A separate probe confirmed that changing the duplicate's status to canceled
removed the relation. Assigning duplicate directly without an original failed
with `missing duplicate relation`.

The [shared duplicate workflow](src/app/issue/services/issue-relation.service.ts)
covers direct creation, relation edits, manual triage and suggestion acceptance.
It replaces a related link for the pair and moves independent attachments to
the original in the same transaction. The link maps each attachment ID to
the surviving ID on the original. Equal IDs denote a move. Different IDs
denote a file already shared by both issues. When several duplicates share
one file, the original keeps a single link until the last contributor leaves.
If the first contributor takes its link back, a remaining contributor supplies
the replacement ID. Undo follows forwarded IDs when the original is also a
duplicate. Each source recovers its own surviving attachment IDs in either
order, and files the original already owned stay in place. The source returns to Backlog unless
the user selected a different status. Markdown files remain with their text.

## Workspace modes

Choose a mode for each type in **Workspace settings → Triage settings → Triage intelligence**.
The existing workspace settings permissions apply (`cycle:read` and `cycle:write`).
Generation uses issue permissions and the caller's access to each target.
Every type starts in `SUGGEST`.

| WorkspaceSettings field              | Type            | Effect of AUTO_APPLY                                                                              |
| ------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------- |
| `triageIntelligenceAssigneeMode`     | `ASSIGNEE`      | Fill the empty field with the highest-scored candidate.                                           |
| `triageIntelligenceProjectMode`      | `PROJECT`       | Fill the empty field with the highest-scored candidate.                                           |
| `triageIntelligenceLabelMode`        | `LABEL`         | Keep existing selections and add only the highest-ranked candidate per empty single-select group. |
| `triageIntelligenceRelatedIssueMode` | `RELATED_ISSUE` | Link distinct related issues.                                                                     |
| `triageIntelligenceSimilarIssueMode` | `SIMILAR_ISSUE` | Mark the issue as a duplicate of the highest-scored original.                                     |

`DISABLED` hides pending suggestions of that type and prevents decisions on them.
An explicit review skips those candidates. If all available types are disabled,
the UI hides generation and the API rejects the request before calling the model.
Changing modes alone never applies an existing suggestion. When a review runs,
`SUGGEST` publishes pending suggestions and `AUTO_APPLY` commits the selected
changes together. Equal scores follow model order. An automatic application
does not accept the issue into the backlog.

## Local model

The issue module owns `IssueSuggestion`, its repository, service and GraphQL
resolvers. The triage module supplies candidates. A suggestion can be useful on
an issue outside triage. No team layer, rule engine, analysis batch or reason table.

Use one entity with `mixinWorkspace(mixinAudit(BaseEntity))` and the default
table name. Inherit the UUID, timestamps, workspace and actors. Follow
[IssueRelation](src/app/issue/entities/issue-relation.entity.ts) for scoped relations.

| Field                                                                       | Stored value                              | Meaning                                                                                   |
| --------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| `issue`                                                                     | Required reference to Issue               | The task being reviewed                                                                   |
| `type`                                                                      | IssueSuggestionType                       | One operation from the table below                                                        |
| `score`                                                                     | Integer, 0 through 100                    | Recommendation strength assigned by the reviewer model                                    |
| `status`                                                                    | IssueSuggestionStatus, initially `ACTIVE` | Shared by all reviewers                                                                   |
| `statusChangedAt`                                                           | Required UTC timestamp                    | Set on creation and on each status change                                                 |
| `suggestedAssignee`, `suggestedProject`, `suggestedLabel`, `suggestedIssue` | Nullable foreign keys                     | Exactly one populated, selected by type                                                   |
| `reasons`                                                                   | JSONB array of reason values              | Evidence for this target                                                                  |
| `reviewedBy`                                                                | Nullable workspace member                 | Who manually accepted or dismissed this suggestion. May be hidden or no longer available. |
| `autoApplied`                                                               | Boolean, initially false                  | True only for suggestions automatically accepted during generation.                       |
| `dismissalReason`                                                           | Nullable text                             | Optional feedback only on dismissal. Trim and store blank as null.                        |

The proposed change and its evidence are immutable. The audit fields identify
the actor. The model gives each suggestion one top-level `score`. The connection orders
by descending score with a stable ID tie-breaker. Rank follows the currently
visible results. A score is an ordering hint, with no calibrated probability
or automatic approval threshold. If the model repeats the same action and
target in one review, the highest-scored proposal wins.

### Type, target and effect

Use identical uppercase enum keys and values. Each row below is one branch of
the agent's Zod discriminated union. Each branch carries `type`, exactly the
listed input ID, `score` and `reasons`. The server supplies the source issue and workspace.

| Type            | Agent input        | Entity target                         | Effect of explicit acceptance                                                                           |
| --------------- | ------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `ASSIGNEE`      | `assigneeId`       | `suggestedAssignee` → WorkspaceMember | Fill an empty assignee with an eligible member                                                          |
| `PROJECT`       | `projectId`        | `suggestedProject` → Project          | Fill an empty project                                                                                   |
| `LABEL`         | `labelId`          | `suggestedLabel` → IssueLabel         | Add one label through `labelIdsToAdd`, replacing any previous selection in the same single-select group |
| `RELATED_ISSUE` | `suggestedIssueId` | `suggestedIssue` → Issue              | Create a symmetric `RELATED` link                                                                       |
| `SIMILAR_ISSUE` | `suggestedIssueId` | `suggestedIssue` → Issue              | Mark the reviewed issue as a duplicate of the suggested original.                                       |

In `SUGGEST` mode the reviewer compares the issues and confirms **Mark as duplicate**.
In `AUTO_APPLY` mode, [candidate selection](src/app/issue/utils/select-issue-suggestions.util.ts)
ignores self-links and chooses the highest-scored duplicate candidate. Once a
duplicate is selected, skip all other suggestions in that review. The original
is where work continues. With no duplicate candidate, other modes apply as usual.
Both paths use the same status change, attachment transfer and undo operations.

Enforce the target mapping and reject self-links with database checks. Use
workspace foreign keys where available. Check member eligibility in the
workspace as in [IssueService](src/app/issue/services/issue.service.ts).
Allow several candidates per type. A partial unique index on the globally unique source ID,
type and the populated target ID for `ACTIVE` rows prevents duplicate cards.
Permanent deletion of the source or target cascades to dependent suggestions.
Losing a citation leaves the proposed target intact.

### Reasons are values

Store one representation. The following is an illustrative stored value for
`reasons`. Each reason has nonblank text and zero or more references. The ID
identifies the cited resource. There is no reason ID, position key or separate
lifecycle. The recommended member is the target. The cited issue is evidence.

```json
[
  {
    "text": "The proposed assignee resolved a similar payment callback failure.",
    "references": [
      { "type": "ISSUE", "id": "0195f58d-70d6-7000-8912-123456789abc" }
    ]
  }
]
```

`ISSUE`, `PROJECT` and `WORKSPACE_MEMBER` are local reference types.
Resolve links and current labels in batches under the reader's permissions.
Omit inaccessible references, including their IDs. Keep restricted names and
excerpts out of stored text. If a reason depends on restricted evidence, hide
that reason from unauthorized readers. Show references next to the text without
parsing Markdown or reconstructing inline offsets.

## Decisions and refresh

| Event               | Result                                                                                                                                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generate            | Validate candidates and their evidence in the selected workspace. Discard self-links, existing assignments and redundant links. Publish distinct suggestions as `ACTIVE` or apply them as `ACCEPTED` according to the workspace modes. |
| Accept              | Apply the domain change and set `ACCEPTED` in one transaction. Invalidate rival assignees or projects for that field. Independent labels and relations stay active.                                                                    |
| Dismiss             | Set only that row to `DISMISSED` with optional feedback. Leave issue status, snooze, labels and relations untouched.                                                                                                                   |
| Manual change       | Mark the affected candidates `STALE` when a single-value field is filled, a label is added or a relation is resolved. Mark remaining active suggestions on a newly duplicated source `STALE`.                                          |
| Leave triage        | Preserve applicable suggestions. A change of queue alone does not invalidate evidence. Hide suggestions while the source is archived or trashed.                                                                                       |
| Explicit reanalysis | On success, replace the reviewed set. Mark its prior active rows `STALE` and insert fresh candidates. A deliberate rerun may propose a previously dismissed target again. Preserve terminal rows.                                      |

Only `ACTIVE` suggestions can be accepted or dismissed. The other statuses are
terminal. Apply the same eligibility checks when listing active candidates
and accepting them. Hide ineligible targets and reject late acceptance.
A permission denial alone must never invalidate another reviewer's suggestion.

Run the model outside database transactions. Publish a complete, valid result
only if the issue, its active suggestions and effective modes are unchanged since analysis began.
Compare the issue update time, active suggestion IDs and modes under the same lock.
Refresh only the categories the caller can review. Keep inaccessible candidates
intact. A valid empty result clears the reviewed set. Model failure, malformed
output or an outdated result leaves the current set intact. Serialize publication and decisions on the
source using the existing domain lock order. Recheck the status and target under
lock. A competing decision fails with a conflict and a failed write rolls back
the decision. Reuse issue updates and relation services, including existing
snooze, history, attachment and cycle behavior.

## GraphQL surface

Selected fields only. Use the existing connection, audit and pagination
conventions. The client sends the suggestion ID for a decision. The server reads
the stored target. Suggestions are shared issue data, so publishing and deciding
require issue update permission and the underlying operation’s permissions.
Restrict reads and decisions to visible targets within a readable issue.
Filter before pagination. Enforce CASL and workspace RLS on every path.

```graphql
enum IssueSuggestionMode {
  DISABLED
  SUGGEST
  AUTO_APPLY
}

enum IssueSuggestionType {
  ASSIGNEE
  PROJECT
  LABEL
  RELATED_ISSUE
  SIMILAR_ISSUE
}

enum IssueSuggestionStatus {
  ACTIVE
  ACCEPTED
  DISMISSED
  STALE
}

enum IssueSuggestionReferenceType {
  ISSUE
  PROJECT
  WORKSPACE_MEMBER
}

type IssueSuggestionReasonReference {
  type: IssueSuggestionReferenceType!
  id: ID!
  label: String
  title: String
}

type IssueSuggestionReason {
  text: String!
  references: [IssueSuggestionReasonReference!]!
}

type IssueSuggestion {
  id: ID!
  issue: Issue!
  type: IssueSuggestionType!
  score: Int!
  status: IssueSuggestionStatus!
  statusChangedAt: DateTime!
  reviewedBy: WorkspaceMember
  autoApplied: Boolean!
  suggestedAssignee: WorkspaceMember
  suggestedProject: Project
  suggestedLabel: IssueLabel
  suggestedIssue: Issue
  reasons: [IssueSuggestionReason!]!
  dismissalReason: String
}

type IssueSuggestionEdge {
  cursor: String!
  node: IssueSuggestion!
}

type IssueSuggestionsGeneratePayload {
  issue: Issue!
  autoApplied: [IssueSuggestion!]!
}

type IssueSuggestionConnection {
  enabledTypes: [IssueSuggestionType!]!
  autoApplyTypes: [IssueSuggestionType!]!
  edges: [IssueSuggestionEdge!]!
  pageInfo: PageInfo!
}

extend type Issue {
  suggestions(
    first: Int
    after: String
    last: Int
    before: String
    status: IssueSuggestionStatus! = ACTIVE
    orderBy: IssueSuggestionOrder
  ): IssueSuggestionConnection!
}

extend type Mutation {
  issueSuggestionsGenerate(issueId: ID!): IssueSuggestionsGeneratePayload!
  issueSuggestionAccept(id: ID!): IssueSuggestion!
  issueSuggestionDismiss(id: ID!, dismissalReason: String): IssueSuggestion!
}
```

The [generation resolver](src/app/triage/resolvers/triage-suggestions.resolver.ts)
calls the read-only agent once per request. It must pass the [Zod schema](src/app/issue/schemas/issue-suggestion.schema.ts)
to Mastra as `structuredOutput: { schema: issueSuggestionsSchema, errorStrategy: "strict" }`.
The prompt supplies the issue ID, enabled types and review instructions. Mastra validates up to
20 suggestions. Read `result.object.suggestions` directly. A generation error
ends the operation before publication. Only a successful review may return an
empty list to clear the current suggestions.
The [suggestion service](src/app/issue/services/issue-suggestion.service.ts)
validates targets and publishes the result. Human review resumes from the
stored status on any later visit. Manual triage, acceptance and dismissal
remain available during a model outage.

## Regression criteria

- Mix all three modes in one workspace. Ensure disabled categories stay hidden, a change during analysis rejects publication, and disabling every category skips the model.
- Verify a second run adds no duplicate links or labels. Auto-applied rows have no reviewer. Both manual acceptance and dismissal record the reviewer when available.
- Reject mismatched types, two populated targets, self-links and foreign workspace IDs. A reference never grants access.
- Two labels and two candidate owners yield four rows. Accept one label and one owner. Only the other owner becomes stale.
- Race two owners, accept against dismiss, and a manual edit against delayed analysis. Verify the persisted issue and suggestion statuses together.
- Verify a failed refresh preserves current suggestions, an empty refresh clears them, and a dismissed target stays dismissed until explicit reanalysis.
- Test automatic duplicate selection with multiple originals, higher-scoring routing proposals and self-links. Verify the stored decision, attachment transfer and undo.
- Test the related → duplicate → unlink sequence inside and outside triage, including an attachment already on the original. Verify both issues after each operation.
- [Attachment regressions](test/e2e/attachments.spec.ts) cover two duplicates
  sharing a file with a common original, both unlink orders and forwarding.
  Check the surviving link after each unlink and the final attachment IDs.
