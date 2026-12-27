import { useMutation } from "@apollo/client/react";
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
import { Input } from "@/components/thread-ui/input/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useLabelCatalog } from "../hooks/use-label-catalog.js";
import { LabelChip } from "./label-chip";
import { workspaceRequest } from "./workspace-form";
import type { IssueLabelCreateInput } from "@/gql/graphql.js";
import type { CatalogDocument, Label } from "../hooks/use-label-catalog.js";

import type { TypedDocumentNode } from "@apollo/client";

type LabelChanges = {
  labelIdsToAdd: Array<string>;
  labelIdsToRemove: Array<string>;
};
type Choices = {
  subject: "IssueLabel" | "ProjectLabel";
  choices: CatalogDocument;
  create: TypedDocumentNode<{ label: Label }, { input: IssueLabelCreateInput }>;
};

export function AssignedLabels({
  title,
  labels,
  choices,
  subject,
  create,
  editable,
  loading,
  error,
  saveLabels,
}: Choices & {
  title: string;
  labels?: Array<Label>;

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
              subject={subject}
              create={create}
              saveLabels={saveLabels}
              assigned={labels}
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
  subject,
  create,
  saveLabels,
  assigned,
  close,
}: Choices & {
  saveLabels: (changes: LabelChanges) => Promise<unknown>;
  assigned: Array<Label>;
  close: () => void;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const [initial] = useState(assigned);
  const [selected, setSelected] = useState(initial);
  const ids = selected.map((l) => l.id);
  const [query, setQuery] = useState("");
  const [newLabels, setNewLabels] = useState<Array<Label>>([]);
  const canCreate = useAbility().can("create", subject);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { labels, loading, error } = useLabelCatalog(choices);
  const [quickCreate] = useMutation(create, { context });
  const all = [...newLabels, ...labels].filter(
    (l) => !l.isGroup && (!l.retiredAt || ids.includes(l.id)),
  );
  const groups = new Map<string, Array<Label>>();
  for (const l of all) {
    const group = l.parent?.name ?? "";
    if (
      !(group + " " + l.name).toLowerCase().includes(query.trim().toLowerCase())
    )
      continue;
    const values = groups.get(group) ?? [];
    values.push(l);
    groups.set(group, values);
  }
  function next(label: Label) {
    return label.parent?.groupType === "SINGLE_SELECT"
      ? selected.filter((l) => l.parent?.id !== label.parent?.id)
      : selected;
  }
  async function quick() {
    setPending(true);
    setFailed(false);
    try {
      const raw = query.trim();
      const match = /^([^/:]+)[/:]([^/:]+)$/.exec(raw);
      const input = match
        ? { parentName: match[1].trim(), name: match[2].trim() }
        : { name: raw };
      const { data } = await quickCreate({ variables: { input } });
      if (!data) throw new Error("Missing label");
      setNewLabels([data.label, ...newLabels]);
      setSelected([...next(data.label), data.label]);
      setQuery("");
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  async function save() {
    setPending(true);
    setFailed(false);
    try {
      const labelIdsToAdd = ids.filter(
        (id) => !initial.some((l) => l.id === id),
      );
      const labelIdsToRemove = initial
        .map((l) => l.id)
        .filter((id) => !ids.includes(id));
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
      {!loading && !error && (
        <>
          <Input
            label={t("search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={pending}
          />
          {canCreate &&
            query.trim() &&
            !all.some(
              (l) => l.name.toLowerCase() === query.trim().toLowerCase(),
            ) && (
              <div className="space-y-1">
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending || ids.length >= 100}
                  onClick={() => void quick()}
                >
                  {t("quick")} “{query.trim()}”
                </Button>
                <p className="text-muted-foreground text-sm">{t("hint")}</p>
              </div>
            )}
          {!groups.size && <p>{query ? t("no_match") : t("empty")}</p>}
          {[...groups].map(([name, items]) => (
            <FieldSet disabled={pending} key={name}>
              <FieldLegend>
                {name || t("ungrouped")}{" "}
                {name &&
                  (items[0].parent?.groupType === "SINGLE_SELECT"
                    ? t("single")
                    : t("multi"))}
              </FieldLegend>
              {items.map((node) => (
                <Field orientation="horizontal" key={node.id}>
                  <Checkbox
                    id={`label-${node.id}`}
                    checked={ids.includes(node.id)}
                    disabled={
                      !ids.includes(node.id) &&
                      (next(node).length >= 100 || Boolean(node.retiredAt))
                    }
                    onCheckedChange={(checked) =>
                      setSelected(
                        checked
                          ? [...next(node), node]
                          : selected.filter((l) => l.id !== node.id),
                      )
                    }
                  />
                  <FieldLabel htmlFor={`label-${node.id}`}>
                    <LabelChip label={{ name: node.name, color: node.color }} />
                    {node.retiredAt && t("retired")}
                  </FieldLabel>
                </Field>
              ))}
            </FieldSet>
          ))}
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
