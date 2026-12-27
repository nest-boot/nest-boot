import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useIssueStatusName } from "../../components/use-issue-status-name";
import { IssueRelationForm } from "./issue-relation-form";
import { toRelationPerspective } from "./issue-relation-perspective";
import type { EditableRelationItem } from "./issue-relation-form";
import type { RelationPerspective } from "./issue-relation-perspective";

export const issueRelationsQuery = graphql(`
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
              status {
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
              status {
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

const issueRelationDeleteMutation = graphql(`
  mutation IssueRelationDelete($id: ID!) {
    issueRelationDelete(id: $id)
  }
`);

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
  const statusName = useIssueStatusName();
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [inverseCursors, setInverseCursors] = useState<Array<string | null>>([
    null,
  ]);
  const [editing, setEditing] = useState<EditableRelationItem | null>();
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
  const [issueRelationDelete, { loading: removing }] = useMutation(
    issueRelationDeleteMutation,
    { context },
  );

  function labelForPerspective(perspective: RelationPerspective): string {
    switch (perspective) {
      case "BLOCKS":
        return t("relation.blocks");
      case "BLOCKED_BY":
        return t("relation.blocked_by");
      case "RELATED":
        return t("relation.related");
      case "DUPLICATE":
        return t("relation.duplicate");
      case "DUPLICATED_BY":
        return t("relation.duplicated_by");
    }
  }

  const outgoing = data?.issue.relations;
  const incoming = data?.issue.inverseRelations;
  const items: Array<EditableRelationItem> = [
    ...(outgoing?.edges.map<EditableRelationItem>(({ node }) => {
      const perspectiveType = toRelationPerspective(node.type, "outgoing");
      return {
        id: node.id,
        label: labelForPerspective(perspectiveType),
        perspectiveType,
        target: node.relatedIssue,
      };
    }) ?? []),
    ...(incoming?.edges.map<EditableRelationItem>(({ node }) => {
      const perspectiveType = toRelationPerspective(node.type, "incoming");
      return {
        id: node.id,
        label: labelForPerspective(perspectiveType),
        perspectiveType,
        target: node.issue,
      };
    }) ?? []),
  ];

  async function removeRelation(id: string) {
    setActionFailed(false);
    try {
      await issueRelationDelete({ variables: { id } });
      if (editing?.id === id) {
        setEditing(undefined);
      }
      await refreshAfterMutation(() => Promise.all([refetch(), onChanged()]));
    } catch {
      setActionFailed(true);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("relation.title")}</h2>
        </CardTitle>
        {editable && editing === undefined && (
          <CardAction>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(null)}
            >
              {t("relation.add")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {loading && <p role="status">{t("common:query.loading")}</p>}
          {error && <p role="alert">{t("relation.load_failed")}</p>}
          {actionFailed && <p role="alert">{t("relation.save_failed")}</p>}
          {editing !== undefined && (
            <IssueRelationForm
              key={editing?.id ?? "new"}
              issueId={issueId}
              relation={editing}
              onCancel={() => setEditing(undefined)}
              onSaved={async () => {
                setEditing(undefined);
                await refreshAfterMutation(() =>
                  Promise.all([refetch(), onChanged()]),
                );
              }}
            />
          )}
          {outgoing && incoming && (
            <>
              {items.length === 0 &&
              cursors.length === 1 &&
              inverseCursors.length === 1 ? (
                <p className="text-muted-foreground text-sm">
                  {t("relation.empty")}
                </p>
              ) : (
                <ul className="divide-y">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-muted-foreground text-xs">
                          {item.label} · {statusName(item.target.status)}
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
                            aria-label={t("relation.edit")}
                            onClick={() => setEditing(item)}
                          >
                            {t("common:action.edit")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={removing}
                            title={
                              item.perspectiveType === "DUPLICATE" ||
                              item.perspectiveType === "DUPLICATED_BY"
                                ? t("relation.undo_duplicate")
                                : undefined
                            }
                            onClick={() => void removeRelation(item.id)}
                          >
                            {t("relation.remove")}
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
        </div>
      </CardContent>
    </Card>
  );
}
