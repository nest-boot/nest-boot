import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { LabelChip } from "../../../components/label-chip";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";

const assignedLabelsQuery = graphql(`
  query AssignedIssueLabels($issueId: ID!) {
    issue(id: $issueId) {
      id
      labels(first: 100) {
        edges {
          node {
            id
            name
            color
          }
        }
      }
    }
  }
`);

const labelChoicesQuery = graphql(`
  query IssueLabelChoices($after: String) {
    labels(first: 20, after: $after) {
      edges {
        node {
          id
          name
          color
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const setLabels = graphql(`
  mutation AssignIssueLabels($input: SetIssueLabelsInput!) {
    setIssueLabels(input: $input) {
      id
      name
      color
    }
  }
`);

export function IssueLabels({
  issueId,
  editable,
}: {
  issueId: string;
  editable: boolean;
}) {
  const { t } = useTranslation("label");
  const workspace = useSelectedWorkspaceContext();
  const [editing, setEditing] = useState(false);
  const { data, loading, error, refetch } = useQuery(assignedLabelsQuery, {
    variables: { issueId },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  const labels = data?.issue.labels.edges.map(({ node }) => node);
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{t("title")}</h2>
        {editable && labels && !editing && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            {t("edit_assignment")}
          </Button>
        )}
      </div>
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {labels &&
        (labels.length ? (
          <ul className="flex flex-wrap gap-2">
            {labels.map((label) => (
              <li key={label.id}>
                <LabelChip label={label} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">{t("none_assigned")}</p>
        ))}
      {labels && editing && (
        <LabelEditor
          issueId={issueId}
          assignedIds={labels.map(({ id }) => id)}
          close={() => setEditing(false)}
          refresh={refetch}
        />
      )}
    </section>
  );
}

function LabelEditor({
  issueId,
  assignedIds,
  close,
  refresh,
}: {
  issueId: string;
  assignedIds: Array<string>;
  close: () => void;
  refresh: () => Promise<unknown>;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const [ids, setIds] = useState(assignedIds);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const [assign] = useMutation(setLabels, { context });
  const { data, loading, error } = useQuery(labelChoicesQuery, {
    variables: { after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });

  async function save() {
    setPending(true);
    setFailed(false);
    try {
      await assign({ variables: { input: { issueId, labelIds: ids } } });
      await refresh();
      close();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {data && (
        <>
          {data.labels.edges.length === 0 && cursors.length === 1 && (
            <p>{t("empty")}</p>
          )}
          <FieldSet disabled={pending}>
            <FieldLegend className="sr-only">
              {t("edit_assignment")}
            </FieldLegend>
            {data.labels.edges.map(({ node }) => (
              <Field orientation="horizontal" key={node.id}>
                <Checkbox
                  id={`label-${node.id}`}
                  checked={ids.includes(node.id)}
                  disabled={!ids.includes(node.id) && ids.length === 100}
                  onCheckedChange={(checked) => {
                    setIds((current) =>
                      checked
                        ? [...current, node.id]
                        : current.filter((id) => id !== node.id),
                    );
                  }}
                />
                <FieldLabel htmlFor={`label-${node.id}`}>
                  <LabelChip label={node} />
                </FieldLabel>
              </Field>
            ))}
          </FieldSet>
          <ConnectionNavigation
            cursors={cursors}
            setCursors={setCursors}
            pageInfo={data.labels.pageInfo}
          />
        </>
      )}
      <p className="text-muted-foreground text-sm">
        {t("selection_count", { count: ids.length })}
      </p>
      {failed && <p role="alert">{t("save_failed")}</p>}
      <div className="flex gap-2">
        <Button disabled={pending} onClick={() => void save()}>
          {t("common:action.save")}
        </Button>
        <Button disabled={pending} variant="outline" onClick={close}>
          {t("common:action.cancel")}
        </Button>
      </div>
    </div>
  );
}
