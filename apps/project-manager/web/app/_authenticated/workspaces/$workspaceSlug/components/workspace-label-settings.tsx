import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { useAbility } from "@/contexts/ability-context";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { SettingsPage } from "../settings/settings-page.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useLabelCatalog } from "../hooks/use-label-catalog.js";
import { LabelForm } from "./label-form.js";
import { LabelGroupSelect } from "./label-group-controls.js";
import { LabelChip } from "./label-chip";
import { workspaceRequest } from "./workspace-form";
import type { IssueLabelCreateInput } from "@/gql/graphql.js";
import type { CatalogDocument, Label } from "../hooks/use-label-catalog.js";
import type { TypedDocumentNode } from "@apollo/client";

type LabelInput = IssueLabelCreateInput;
export type LabelDocuments = {
  list: CatalogDocument;
  move: TypedDocumentNode<
    unknown,
    { ids: Array<string>; parentId: string | null }
  >;
  retire: TypedDocumentNode<unknown, { id: string }>;
  restore: TypedDocumentNode<unknown, { id: string }>;
  dissolve: TypedDocumentNode<unknown, { id: string }>;
  create: TypedDocumentNode<unknown, { input: LabelInput }>;
  update: TypedDocumentNode<
    unknown,
    { id: string; input: Partial<LabelInput> }
  >;
  remove: TypedDocumentNode<unknown, { id: string }>;
};

export function WorkspaceLabelSettings({
  subject,
  title,
  deleteDescription,
  documents,
}: {
  subject: "IssueLabel" | "ProjectLabel";
  title: string;
  deleteDescription: string;
  documents: LabelDocuments;
}) {
  const { t } = useTranslation("label");
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  if (!ability.can("read", subject))
    return (
      <SettingsPage title={title}>
        <PageLayoutSection>
          <p>{t("read_denied")}</p>
        </PageLayoutSection>
      </SettingsPage>
    );
  return (
    <WorkspaceLabels
      key={workspace.id}
      title={title}
      subject={subject}
      deleteDescription={deleteDescription}
      documents={documents}
    />
  );
}

function WorkspaceLabels({
  title,
  subject,
  deleteDescription,
  documents,
}: {
  title: string;
  subject: "IssueLabel" | "ProjectLabel";
  deleteDescription: string;
  documents: LabelDocuments;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [selected, setSelected] = useState<Array<string>>([]);
  const [target, setTarget] = useState("");
  const [newGroup, setNewGroup] = useState(false);
  const [query, setQuery] = useState("");
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<Label | null>();
  const [failed, setFailed] = useState<"delete_failed" | "conflict">();
  const context = workspaceRequest(workspace.slug);
  const { labels, groups, loading, error, refetch } = useLabelCatalog(
    documents.list,
  );
  const rows = labels
    .filter((l) =>
      [l.name, l.parent?.name].some((name) =>
        name?.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    )
    .sort((a, b) => {
      const key = (l: Label) => l.parent?.name ?? l.name;
      return (
        key(a).localeCompare(key(b)) ||
        Number(b.isGroup) - Number(a.isGroup) ||
        a.name.localeCompare(b.name)
      );
    });
  const [retire] = useMutation(documents.retire, { context });
  const [restore] = useMutation(documents.restore, { context });
  const [move] = useMutation(documents.move, { context });
  const [dissolve] = useMutation(documents.dissolve, { context });
  const busy = working || editing !== undefined || loading;
  async function act(
    run: () => Promise<unknown>,
    title?: string,
    description?: string,
  ) {
    if (
      title &&
      !(await alertDialog({
        title,
        description,
        confirmText: title,
        cancelText: t("common:action.cancel"),
      }))
    )
      return;
    setWorking(true);
    setFailed(undefined);
    try {
      await run();
      await refresh();
    } catch {
      setFailed("conflict");
    } finally {
      setWorking(false);
    }
  }
  const [labelDelete, { loading: removing }] = useMutation(documents.remove, {
    context,
  });

  async function refresh() {
    setSelected([]);
    setTarget("");
    setQuery("");
    await refreshAfterMutation(() => refetch(), {
      retryInPage: true,
    });
  }

  async function removeLabel(label: Label) {
    const confirmed = await alertDialog({
      title: t("delete_title", { name: label.name }),
      description: label.isGroup ? t("delete_group") : deleteDescription,
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setFailed(undefined);
    try {
      await labelDelete({ variables: { id: label.id } });
      setEditing(undefined);
      await refresh();
    } catch {
      setFailed("delete_failed");
    }
  }

  return (
    <SettingsPage
      title={title}
      description={
        subject === "IssueLabel"
          ? t("issue:label_settings.hint")
          : t("project:label_settings.hint")
      }
      primaryAction={
        ability.can("create", subject) && editing === undefined
          ? {
              label: t("common:action.create"),
              disabled: removing || working || loading || Boolean(error),
              onAction: () => {
                setNewGroup(false);
                setEditing(null);
              },
            }
          : undefined
      }
    >
      <PageLayoutSection>
        {editing !== undefined && (
          <LabelForm
            key={editing?.id ?? "new"}
            label={editing}
            groups={groups}
            createGroup={newGroup}
            selected={selected}
            documents={documents}
            cancel={() => setEditing(undefined)}
            saved={async () => {
              setEditing(undefined);
              await refresh();
            }}
          />
        )}
        <Card>
          <CardContent>
            <div className="space-y-3">
              {loading && <QueryLoading />}
              {error && <ListReadError error={error} retry={refetch} />}
              {failed && (
                <p role="alert">
                  {failed === "delete_failed"
                    ? t("delete_failed")
                    : t("conflict")}
                </p>
              )}
              {!loading && !error && (
                <div className="flex flex-wrap items-end gap-2">
                  <Input
                    label={t("search")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {ability.can("create", subject) && (
                    <Button
                      variant="outline"
                      disabled={busy || removing}
                      onClick={() => {
                        setNewGroup(true);
                        setEditing(null);
                      }}
                    >
                      {t("new_group")}
                    </Button>
                  )}
                  {selected.length > 0 && (
                    <>
                      <LabelGroupSelect
                        moving
                        disabled={busy}
                        groups={groups}
                        value={target}
                        onChange={setTarget}
                      />
                      <Button
                        disabled={busy || removing}
                        onClick={() =>
                          void act(() =>
                            move({
                              variables: {
                                ids: selected,
                                parentId: target || null,
                              },
                            }),
                          )
                        }
                      >
                        {t("move")} ({selected.length})
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setSelected([])}
                      >
                        {t("clear")}
                      </Button>
                    </>
                  )}
                </div>
              )}
              {!loading && !error && (
                <>
                  {rows.length === 0 && (
                    <Empty title={query ? t("no_match") : t("empty")} />
                  )}
                  <ul className="divide-y empty:hidden">
                    {rows.map((node) => (
                      <li
                        className="flex flex-wrap items-center justify-between gap-2 py-3"
                        key={node.id}
                      >
                        <div
                          className={
                            node.parent ? "ms-5 space-y-1" : "space-y-1"
                          }
                        >
                          <div className="flex items-center gap-2">
                            {ability.can("update", subject) &&
                              !node.isGroup && (
                                <Checkbox
                                  aria-label={t("choose", { name: node.name })}
                                  checked={selected.includes(node.id)}
                                  disabled={
                                    busy ||
                                    removing ||
                                    (!selected.includes(node.id) &&
                                      selected.length >= 250)
                                  }
                                  onCheckedChange={(checked) =>
                                    setSelected((prev) =>
                                      checked
                                        ? [...prev, node.id]
                                        : prev.filter((id) => id !== node.id),
                                    )
                                  }
                                />
                              )}
                            <LabelChip label={node} />
                            {node.isGroup && (
                              <span className="text-muted-foreground text-sm">
                                {node.groupType === "MULTI_SELECT"
                                  ? t("multi")
                                  : t("single")}
                              </span>
                            )}
                            {node.retiredAt && (
                              <span className="text-muted-foreground text-sm">
                                {t("retired")}
                              </span>
                            )}
                          </div>
                          {node.description && (
                            <p className="text-muted-foreground text-sm wrap-anywhere">
                              {node.description}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ability.can("update", subject) && (
                            <>
                              <Button
                                variant="ghost"
                                disabled={busy || removing}
                                onClick={() =>
                                  void act(
                                    () =>
                                      (node.retiredAt ? restore : retire)({
                                        variables: { id: node.id },
                                      }),
                                    node.isGroup
                                      ? t(node.retiredAt ? "restore" : "retire")
                                      : undefined,
                                    t(
                                      node.retiredAt
                                        ? "restore_group"
                                        : "retire_group",
                                    ),
                                  )
                                }
                              >
                                {t(node.retiredAt ? "restore" : "retire")}
                              </Button>
                              {node.isGroup &&
                                ability.can("delete", subject) && (
                                  <Button
                                    variant="ghost"
                                    disabled={busy || removing}
                                    onClick={() =>
                                      void act(
                                        () =>
                                          dissolve({
                                            variables: { id: node.id },
                                          }),
                                        t("dissolve"),
                                        t("keep"),
                                      )
                                    }
                                  >
                                    {t("dissolve")}
                                  </Button>
                                )}
                            </>
                          )}
                          {ability.can("update", subject) && (
                            <Button
                              variant="ghost"
                              disabled={busy || removing}
                              onClick={() => setEditing(node)}
                            >
                              {t("common:action.edit")}
                            </Button>
                          )}
                          {ability.can("delete", subject) && (
                            <Button
                              variant="ghost"
                              disabled={removing || busy}
                              onClick={() => void removeLabel(node)}
                            >
                              {t("common:action.delete")}
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </PageLayoutSection>
    </SettingsPage>
  );
}
