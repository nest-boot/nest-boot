import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { graphql } from "@/gql";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { toDirectedRelationInput } from "./issue-relation-perspective";
import type { RelationPerspective } from "./issue-relation-perspective";
import type { IssueStatusType } from "@/gql/graphql";

export interface EditableRelationItem {
  id: string;
  label: string;
  perspectiveType: RelationPerspective;
  target: {
    id: string;
    number: number;
    title: string;
    status: {
      id: string;
      name: string;
      type: IssueStatusType;
    };
  };
}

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

const issueRelationCreateMutation = graphql(`
  mutation IssueRelationCreate($input: IssueRelationCreateInput!) {
    issueRelationCreate(input: $input) {
      id
    }
  }
`);

const issueRelationUpdateMutation = graphql(`
  mutation IssueRelationUpdate($id: ID!, $input: IssueRelationUpdateInput!) {
    issueRelationUpdate(id: $id, input: $input) {
      id
    }
  }
`);

export function IssueRelationForm({
  issueId,
  relation,
  onSaved,
  onDuplicate,
  onCancel,
}: {
  issueId: string;
  relation: EditableRelationItem | null;
  onSaved: () => Promise<void>;
  onDuplicate?: (relatedIssueId: string) => Promise<void>;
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

  const [issueRelationCreate] = useMutation(issueRelationCreateMutation, {
    context,
  });
  const [issueRelationUpdate] = useMutation(issueRelationUpdateMutation, {
    context,
  });
  const choices = useQuery(issueRelationTargetChoicesQuery, {
    variables: { query: search.trim() || null },
    context,
    fetchPolicy: "no-cache",
  });

  const targetPage = choices.data?.issues;
  const targetOptions = [
    { value: "", label: t("relation.select") },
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
      if (onDuplicate) {
        await onDuplicate(relatedIssueId);
      } else if (relation) {
        await issueRelationUpdate({ variables: { id: relation.id, input } });
      } else {
        await issueRelationCreate({ variables: { input } });
      }
      await onSaved();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 border-b pb-3">
      <FieldSet disabled={pending}>
        <FormLayout>
          {(onDuplicate ||
            relationType === "DUPLICATE" ||
            relationType === "DUPLICATED_BY") && (
            <FormLayoutItem>
              <p className="text-muted-foreground text-sm">
                {t("triage.transfer_attachments")}
              </p>
            </FormLayoutItem>
          )}
          {!onDuplicate && (
            <FormLayoutItem>
              <Select<RelationPerspective>
                label={t("relation.type")}
                value={relationType}
                onValueChange={(value) => {
                  if (value) setRelationType(value);
                }}
                items={[
                  { value: "BLOCKS", label: t("relation.blocks") },
                  { value: "BLOCKED_BY", label: t("relation.blocked_by") },
                  { value: "RELATED", label: t("relation.related") },
                  { value: "DUPLICATE", label: t("relation.duplicate") },
                  {
                    value: "DUPLICATED_BY",
                    label: t("relation.duplicated_by"),
                  },
                ]}
              />
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <Input
              label={t("relation.search")}
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
                setRelatedIssueId("");
              }}
            />
          </FormLayoutItem>
          <FormLayoutItem>
            <Select<string>
              label={t("relation.target")}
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
              <p role="alert">{t("relation.save_failed")}</p>
            </FormLayoutItem>
          )}
          <FormLayoutItem>
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={pending || !relatedIssueId}
                onClick={() => void save()}
              >
                {onDuplicate
                  ? t("triage.duplicate")
                  : t(relation ? "common:action.save" : "common:action.create")}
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
