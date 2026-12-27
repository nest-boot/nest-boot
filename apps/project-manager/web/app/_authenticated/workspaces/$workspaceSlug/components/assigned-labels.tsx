import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";

import { Button } from "@/components/thread-ui/button";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  Field,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/thread-ui/field/index.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { ConnectionNavigation } from "./connection-navigation";
import { LabelChip } from "./label-chip";
import { workspaceRequest } from "./workspace-form";

import type { TypedDocumentNode } from "@apollo/client";

type LabelChanges = {
  labelIdsToAdd: Array<string>;
  labelIdsToRemove: Array<string>;
};
type Label = { id: string; name: string; color: string };
type ChoicesDocument = TypedDocumentNode<
  {
    labels: {
      edges: Array<{ node: Label }>;
      pageInfo: { hasNextPage: boolean; endCursor?: string | null };
    };
  },
  { after?: string | null }
>;

export function AssignedLabels({
  title,
  labels,
  choices,
  editable,
  loading,
  error,
  saveLabels,
}: {
  title: string;
  labels?: Array<Label>;
  choices: ChoicesDocument;
  editable: boolean;
  loading: boolean;
  error?: Error;
  saveLabels: (changes: LabelChanges) => Promise<unknown>;
}) {
  const { t } = useTranslation("label");
  const [editing, setEditing] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {editable && labels && !editing && (
          <CardAction>
            <Button
              size="sm"
              variant="outline"
              aria-label={t("edit_assignment")}
              onClick={() => setEditing(true)}
            >
              {t("common:action.edit")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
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
              <p className="text-muted-foreground text-sm">
                {t("none_assigned")}
              </p>
            ))}
          {labels && editing && (
            <LabelEditor
              choices={choices}
              saveLabels={saveLabels}
              assignedIds={labels.map(({ id }) => id)}
              close={() => setEditing(false)}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function LabelEditor({
  choices,
  saveLabels,
  assignedIds,
  close,
}: {
  choices: ChoicesDocument;
  saveLabels: (changes: LabelChanges) => Promise<unknown>;
  assignedIds: Array<string>;
  close: () => void;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const [initial] = useState(assignedIds);
  const [ids, setIds] = useState(initial);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error } = useQuery(choices, {
    variables: { after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });

  async function save() {
    setPending(true);
    setFailed(false);
    try {
      const labelIdsToAdd = ids.filter((id) => !initial.includes(id));
      const labelIdsToRemove = initial.filter((id) => !ids.includes(id));
      if (labelIdsToAdd.length || labelIdsToRemove.length) {
        await saveLabels({ labelIdsToAdd, labelIdsToRemove });
      }
      close();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 border-t pt-3">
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
