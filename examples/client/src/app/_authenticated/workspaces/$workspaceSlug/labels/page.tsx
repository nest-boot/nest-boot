import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { Textarea } from "@/components/thread-ui/textarea";
import { FieldSet } from "@/components/ui/field";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../components/connection-navigation";
import { LabelChip } from "../components/label-chip";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { WorkspaceLabelsQuery } from "@/gql/graphql";

const labelsQuery = graphql(`
  query WorkspaceLabels($after: String) {
    labels(first: 20, after: $after) {
      edges {
        node {
          id
          name
          color
          description
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const createLabel = graphql(`
  mutation CreateWorkspaceLabel($input: CreateLabelInput!) {
    createLabel(input: $input) {
      id
    }
  }
`);
const updateLabel = graphql(`
  mutation UpdateWorkspaceLabel($id: ID!, $input: UpdateLabelInput!) {
    updateLabel(id: $id, input: $input) {
      id
    }
  }
`);
const deleteLabel = graphql(`
  mutation DeleteWorkspaceLabel($id: ID!) {
    deleteLabel(id: $id)
  }
`);

type Label = WorkspaceLabelsQuery["labels"]["edges"][number]["node"];

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/labels/",
)({
  component: LabelsPage,
});

function LabelsPage() {
  const { t } = useTranslation("label");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  return (
    <Page title={t("title")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "IssueLabel") ? (
            <WorkspaceLabels key={workspace.id} />
          ) : (
            <p>{t("read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function WorkspaceLabels() {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<Label | null>();
  const [failed, setFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error, refetch } = useQuery(labelsQuery, {
    variables: { after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });
  const [remove, { loading: removing }] = useMutation(deleteLabel, { context });

  async function refresh() {
    setCursors([null]);
    await refetch({ after: null });
  }

  async function removeLabel(label: Label) {
    const confirmed = await alertDialog({
      title: t("delete_title", { name: label.name }),
      description: t("delete_description"),
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setFailed(false);
    try {
      await remove({ variables: { id: label.id } });
      setEditing(undefined);
      await refresh();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="space-y-3">
      {ability.can("create", "IssueLabel") && (
        <Button onClick={() => setEditing(null)}>{t("new_label")}</Button>
      )}
      {editing !== undefined && (
        <LabelForm
          key={editing?.id ?? "new"}
          label={editing}
          cancel={() => setEditing(undefined)}
          saved={async () => {
            setEditing(undefined);
            await refresh();
          }}
        />
      )}
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {failed && <p role="alert">{t("delete_failed")}</p>}
      {data && (
        <>
          {data.labels.edges.length === 0 && <p>{t("empty")}</p>}
          <ul className="divide-y rounded-md border empty:hidden">
            {data.labels.edges.map(({ node }) => (
              <li
                className="flex flex-wrap items-center justify-between gap-3 p-3"
                key={node.id}
              >
                <div className="space-y-1">
                  <LabelChip label={node} />
                  {node.description && (
                    <p className="text-muted-foreground text-sm wrap-anywhere">
                      {node.description}
                    </p>
                  )}
                </div>
                <div className="flex gap-1">
                  {ability.can("update", "IssueLabel") && (
                    <Button variant="ghost" onClick={() => setEditing(node)}>
                      {t("common:action.edit")}
                    </Button>
                  )}
                  {ability.can("delete", "IssueLabel") && (
                    <Button
                      variant="ghost"
                      disabled={removing}
                      onClick={() => void removeLabel(node)}
                    >
                      {t("common:action.delete")}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <ConnectionNavigation
            cursors={cursors}
            setCursors={setCursors}
            pageInfo={data.labels.pageInfo}
          />
        </>
      )}
    </div>
  );
}

function LabelForm({
  label,
  cancel,
  saved,
}: {
  label: Label | null;
  cancel: () => void;
  saved: () => Promise<void>;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [create] = useMutation(createLabel, { context });
  const [update] = useMutation(updateLabel, { context });
  const { pending, failed, submit } = useFormRequest();
  return (
    <form
      className="max-w-xl rounded-md border p-4"
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const input = {
            name: formValue(data, "name"),
            color: formValue(data, "color"),
            description: formValue(data, "description") || null,
          };
          if (label) await update({ variables: { id: label.id, input } });
          else await create({ variables: { input } });
          await saved();
        })
      }
    >
      <FieldSet disabled={pending}>
        <Input
          name="name"
          label={t("name")}
          defaultValue={label?.name}
          maxLength={120}
          required
        />
        <Input
          name="color"
          label={t("color")}
          className="w-24"
          type="color"
          defaultValue={label?.color ?? "#64748b"}
        />
        <Textarea
          name="description"
          label={t("description")}
          defaultValue={label?.description ?? ""}
          maxLength={5000}
        />
        {failed && <p role="alert">{t("save_failed")}</p>}
        <div className="flex gap-2">
          <Button type="submit">{t("common:action.save")}</Button>
          <Button type="button" variant="outline" onClick={cancel}>
            {t("common:action.cancel")}
          </Button>
        </div>
      </FieldSet>
    </form>
  );
}
