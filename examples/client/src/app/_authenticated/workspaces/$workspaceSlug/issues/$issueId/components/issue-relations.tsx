import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { FieldSet } from "@/components/ui/field";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useIssueStateName } from "../../components/use-issue-state-name";
import type { IssueRelationType, WorkflowStateType } from "@/gql/graphql";

type RelationPerspective =
  | "BLOCKS"
  | "BLOCKED_BY"
  | "RELATED"
  | "DUPLICATE"
  | "DUPLICATED_BY";

const issueRelationsQuery = graphql(`
  query IssueRelations($issueId: ID!, $after: String, $inverseAfter: String) {
    issue(id: $issueId) {
      id
      relations(first: 20, after: $after) {
        edges {
          node {
            id
            type
            relatedIssue {
              id
              number
              title
              state {
                id
                name
                type
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
      inverseRelations(first: 20, after: $inverseAfter) {
        edges {
          node {
            id
            type
            issue {
              id
              number
              title
              state {
                id
                name
                type
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

const issueRelationTargetChoicesQuery = graphql(`
  query IssueRelationTargetChoices($after: String, $query: String) {
    issues(first: 20, after: $after, query: $query) {
      edges {
        node {
          id
          number
          title
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const createIssueRelationMutation = graphql(`
  mutation CreateIssueRelation($input: CreateIssueRelationInput!) {
    createIssueRelation(input: $input) {
      id
    }
  }
`);

const updateIssueRelationMutation = graphql(`
  mutation UpdateIssueRelation($id: ID!, $input: UpdateIssueRelationInput!) {
    updateIssueRelation(id: $id, input: $input) {
      id
    }
  }
`);

const deleteIssueRelationMutation = graphql(`
  mutation DeleteIssueRelation($id: ID!) {
    deleteIssueRelation(id: $id)
  }
`);

interface ListedRelationItem {
  id: string;
  label: string;
  perspectiveType: RelationPerspective;
  target: {
    id: string;
    number: number;
    title: string;
    state: {
      id: string;
      name: string;
      type: WorkflowStateType;
    };
  };
}

function toDirectedRelationInput(
  currentIssueId: string,
  otherIssueId: string,
  perspective: RelationPerspective,
): {
  issueId: string;
  relatedIssueId: string;
  type: IssueRelationType;
} {
  switch (perspective) {
    case "BLOCKED_BY":
      return {
        issueId: otherIssueId,
        relatedIssueId: currentIssueId,
        type: "BLOCKS",
      };
    case "DUPLICATED_BY":
      return {
        issueId: otherIssueId,
        relatedIssueId: currentIssueId,
        type: "DUPLICATE",
      };
    case "BLOCKS":
    case "RELATED":
    case "DUPLICATE":
      return {
        issueId: currentIssueId,
        relatedIssueId: otherIssueId,
        type: perspective,
      };
  }
}

export function IssueRelations({
  issueId,
  editable,
  onChanged,
}: {
  issueId: string;
  editable: boolean;
  onChanged: () => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const stateName = useIssueStateName();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [inverseCursors, setInverseCursors] = useState<Array<string | null>>([
    null,
  ]);
  const [editing, setEditing] = useState<ListedRelationItem | null>();
  const [actionFailed, setActionFailed] = useState(false);

  const { data, loading, error, refetch } = useQuery(issueRelationsQuery, {
    variables: {
      issueId,
      after: cursors.at(-1),
      inverseAfter: inverseCursors.at(-1),
    },
    context,
    fetchPolicy: "no-cache",
  });
  const [remove, { loading: removing }] = useMutation(
    deleteIssueRelationMutation,
    { context },
  );

  const outgoing = data?.issue.relations;
  const incoming = data?.issue.inverseRelations;
  const items: Array<ListedRelationItem> = [
    ...(outgoing?.edges.map<ListedRelationItem>(({ node }) => ({
      id: node.id,
      label:
        node.type === "BLOCKS"
          ? t("relation_blocks")
          : node.type === "DUPLICATE"
            ? t("relation_duplicate_of")
            : t("relation_relates_to"),
      perspectiveType:
        node.type === "BLOCKS"
          ? "BLOCKS"
          : node.type === "DUPLICATE"
            ? "DUPLICATE"
            : "RELATED",
      target: node.relatedIssue,
    })) ?? []),
    ...(incoming?.edges.map<ListedRelationItem>(({ node }) => ({
      id: node.id,
      label:
        node.type === "BLOCKS"
          ? t("relation_blocked_by")
          : node.type === "DUPLICATE"
            ? t("relation_duplicated_by")
            : t("relation_relates_to"),
      perspectiveType:
        node.type === "BLOCKS"
          ? "BLOCKED_BY"
          : node.type === "DUPLICATE"
            ? "DUPLICATED_BY"
            : "RELATED",
      target: node.issue,
    })) ?? []),
  ];

  async function removeRelation(id: string) {
    setActionFailed(false);
    try {
      await remove({ variables: { id } });
      if (editing?.id === id) {
        setEditing(undefined);
      }
      await Promise.all([refetch(), onChanged()]);
    } catch {
      setActionFailed(true);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{t("relations")}</h2>
        {editable && editing === undefined && (
          <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
            {t("add_relation")}
          </Button>
        )}
      </div>
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("relation_load_failed")}</p>}
      {actionFailed && <p role="alert">{t("relation_save_failed")}</p>}
      {editing !== undefined && (
        <IssueRelationForm
          key={editing?.id ?? "new"}
          issueId={issueId}
          relation={editing}
          onCancel={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined);
            await Promise.all([refetch(), onChanged()]);
          }}
        />
      )}
      {outgoing && incoming && (
        <>
          {items.length === 0 &&
          cursors.length === 1 &&
          inverseCursors.length === 1 ? (
            <p className="text-muted-foreground text-sm">{t("no_relations")}</p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-muted-foreground text-xs">
                      {item.label} · {stateName(item.target.state)}
                    </div>
                    <Link
                      className="block truncate hover:underline"
                      to="/workspaces/$workspaceSlug/issues/$issueId"
                      params={{
                        workspaceSlug: workspace.slug,
                        issueId: item.target.id,
                      }}
                    >
                      #{item.target.number} · {item.target.title}
                    </Link>
                  </div>
                  {editable && (
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={removing}
                        onClick={() => setEditing(item)}
                      >
                        {t("edit_relation")}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={removing}
                        onClick={() => void removeRelation(item.id)}
                      >
                        {t("remove_relation")}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <ConnectionNavigation
            cursors={cursors}
            setCursors={setCursors}
            pageInfo={outgoing.pageInfo}
          />
          <ConnectionNavigation
            cursors={inverseCursors}
            setCursors={setInverseCursors}
            pageInfo={incoming.pageInfo}
          />
        </>
      )}
    </section>
  );
}

function IssueRelationForm({
  issueId,
  relation,
  onSaved,
  onCancel,
}: {
  issueId: string;
  relation: ListedRelationItem | null;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [relationType, setRelationType] = useState<RelationPerspective>(
    relation?.perspectiveType ?? "BLOCKS",
  );
  const [relatedIssueId, setRelatedIssueId] = useState(
    relation?.target.id ?? "",
  );
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);

  const [create] = useMutation(createIssueRelationMutation, { context });
  const [update] = useMutation(updateIssueRelationMutation, { context });
  const choices = useQuery(issueRelationTargetChoicesQuery, {
    variables: { query: search.trim() || null },
    context,
    fetchPolicy: "no-cache",
  });

  const targetPage = choices.data?.issues;
  const targetOptions = [
    { value: "", label: t("select_related_issue") },
    ...(targetPage?.edges
      .filter(({ node }) => node.id !== issueId)
      .map(({ node }) => ({
        value: node.id,
        label: `#${node.number} · ${node.title}`,
      })) ?? []),
  ];
  if (
    relation &&
    !targetOptions.some(({ value }) => value === relation.target.id)
  ) {
    targetOptions.push({
      value: relation.target.id,
      label: `#${relation.target.number} · ${relation.target.title}`,
    });
  }

  async function loadMoreTargets(after: string) {
    setLoadMoreFailed(false);
    try {
      await choices.fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          issues: {
            ...fetchMoreResult.issues,
            edges: [...previous.issues.edges, ...fetchMoreResult.issues.edges],
          },
        }),
      });
    } catch {
      setLoadMoreFailed(true);
    }
  }

  async function save() {
    if (!relatedIssueId) {
      return;
    }
    setPending(true);
    setFailed(false);
    try {
      const input = toDirectedRelationInput(
        issueId,
        relatedIssueId,
        relationType,
      );
      if (relation) {
        await update({ variables: { id: relation.id, input } });
      } else {
        await create({ variables: { input } });
      }
      await onSaved();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      <FieldSet disabled={pending}>
        <FormLayout>
          <FormLayoutItem>
            <Select<RelationPerspective>
              label={t("relation_type")}
              value={relationType}
              onValueChange={(value) => {
                if (value) setRelationType(value);
              }}
              items={[
                { value: "BLOCKS", label: t("relation_blocks") },
                { value: "BLOCKED_BY", label: t("relation_blocked_by") },
                { value: "RELATED", label: t("relation_relates_to") },
                { value: "DUPLICATE", label: t("relation_duplicate_of") },
                { value: "DUPLICATED_BY", label: t("relation_duplicated_by") },
              ]}
            />
          </FormLayoutItem>
          <FormLayoutItem>
            <Input
              label={t("search_related_issue")}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
                setRelatedIssueId("");
              }}
            />
          </FormLayoutItem>
          <FormLayoutItem>
            <Select<string>
              label={t("related_issue")}
              value={relatedIssueId}
              disabled={pending || choices.loading}
              onValueChange={(value) => setRelatedIssueId(value ?? "")}
              items={targetOptions}
            />
            {(choices.error || loadMoreFailed) && (
              <p role="alert">{t("load_failed")}</p>
            )}
            {targetPage?.pageInfo.hasNextPage &&
              targetPage.pageInfo.endCursor && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={pending || choices.loading}
                  onClick={() => {
                    const after = targetPage.pageInfo.endCursor;
                    if (after) void loadMoreTargets(after);
                  }}
                >
                  {t("load_more_issues")}
                </Button>
              )}
          </FormLayoutItem>
          {failed && (
            <FormLayoutItem>
              <p role="alert">{t("relation_save_failed")}</p>
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={pending || !relatedIssueId}
                onClick={() => void save()}
              >
                {t("common:action.save")}
              </Button>
              <Button type="button" variant="outline" onClick={onCancel}>
                {t("common:action.cancel")}
              </Button>
            </div>
          </FormLayoutItem>
        </FormLayout>
      </FieldSet>
    </div>
  );
}
