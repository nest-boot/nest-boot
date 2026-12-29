import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Archive,
  ArchiveRestore,
  Ellipsis,
  Pencil,
  Plus,
  Trash2,
  Ungroup,
} from "lucide-react";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { FormDialog } from "@/components/form/form-dialog.js";
import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { SettingsPage } from "../settings/settings-page.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { useLabelCatalog } from "../hooks/use-label-catalog.js";
import { LabelTree } from "./label-tree.js";
import { LabelForm } from "./label-form.js";
import { LabelGroupSelect } from "./label-group-controls.js";

import { workspaceRequest } from "./workspace-form.js";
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
  const [moving, setMoving] = useState(false);
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<{
    label: Label | null;
    group?: boolean;
    parentId?: string;
  }>();
  const [failed, setFailed] = useState<"delete_failed" | "conflict">();
  const context = workspaceRequest(workspace.slug);
  const { labels, groups, loading, error, refetch } = useLabelCatalog(
    documents.list,
  );
  const canCreate = ability.can("create", subject);
  const canUpdate = ability.can("update", subject);
  const canDelete = ability.can("delete", subject);
  const [update] = useMutation(documents.update, { context });
  const [remove] = useMutation(documents.remove, { context });
  const [retire] = useMutation(documents.retire, { context });
  const [restore] = useMutation(documents.restore, { context });
  const [move] = useMutation(documents.move, { context });
  const [dissolve] = useMutation(documents.dissolve, { context });
  const busy = working || loading || Boolean(error) || !!editing || moving;
  async function refresh() {
    setSelected([]);
    setFailed(undefined);
    setMoving(false);
    setTarget("");
    setEditing(undefined);
    await refreshAfterMutation(() => refetch(), { retryInPage: true });
  }

  async function act(
    run: () => Promise<unknown>,
    failure: "delete_failed" | "conflict" = "conflict",
  ) {
    setWorking(true);
    setFailed(undefined);
    try {
      await run();
      await refresh();
      return true;
    } catch {
      setFailed(failure);
      return false;
    } finally {
      setWorking(false);
    }
  }

  async function changeState(node: Label) {
    if (node.isGroup) {
      const action = t(node.retiredAt ? "restore" : "retire");
      if (
        !(await alertDialog({
          title: action,
          description: t(node.retiredAt ? "restore_group" : "retire_group"),
          confirmText: action,
          cancelText: t("common:action.cancel"),
        }))
      )
        return;
    }
    await act(() =>
      (node.retiredAt ? restore : retire)({ variables: { id: node.id } }),
    );
  }

  async function removeLabel(node: Label, keep = false) {
    if (
      !(await alertDialog({
        title: keep ? t("dissolve") : t("delete_title", { name: node.name }),
        description: keep
          ? t("keep")
          : node.isGroup
            ? t("delete_group")
            : deleteDescription,
        confirmText: keep ? t("dissolve") : t("common:action.delete"),
        cancelText: t("common:action.cancel"),
        variant: keep ? "default" : "destructive",
      }))
    )
      return;
    await act(
      () => (keep ? dissolve : remove)({ variables: { id: node.id } }),
      keep ? "conflict" : "delete_failed",
    );
  }

  function actions(node: Label) {
    const addChild = canCreate && node.isGroup && !node.retiredAt;
    if (!canUpdate && !canDelete && !addChild) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("actions", { name: node.name })}
              disabled={busy}
            >
              <Ellipsis />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-max min-w-40">
          {addChild && (
            <DropdownMenuItem
              onClick={() => setEditing({ label: null, parentId: node.id })}
            >
              <Plus />
              {t("add_child")}
            </DropdownMenuItem>
          )}
          {canUpdate && (
            <>
              <DropdownMenuItem onClick={() => setEditing({ label: node })}>
                <Pencil />
                {t("common:action.edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void changeState(node)}>
                {node.retiredAt ? <ArchiveRestore /> : <Archive />}
                {t(node.retiredAt ? "restore" : "retire")}
              </DropdownMenuItem>
              {node.isGroup && canDelete && (
                <DropdownMenuItem onClick={() => void removeLabel(node, true)}>
                  <Ungroup />
                  {t("dissolve")}
                </DropdownMenuItem>
              )}
            </>
          )}
          {canDelete && (
            <>
              {(canUpdate || addChild) && <DropdownMenuSeparator />}
              <DropdownMenuItem
                variant="destructive"
                onClick={() => void removeLabel(node)}
              >
                <Trash2 />
                {t("common:action.delete")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <SettingsPage
      title={title}
      variant="full"
      primaryAction={
        canCreate
          ? {
              label: t("quick"),
              disabled: busy,
              onAction: () => setEditing({ label: null }),
            }
          : undefined
      }
      secondaryActions={
        canCreate
          ? [
              {
                label: t("new_group"),
                disabled: busy,
                onAction: () => setEditing({ label: null, group: true }),
              },
            ]
          : undefined
      }
    >
      <PageLayoutSection>
        {editing && (
          <LabelForm
            label={editing.label}
            groups={groups}
            createGroup={!!editing.group}
            initialGroup={editing.parentId}
            selected={selected}
            documents={documents}
            cancel={() => setEditing(undefined)}
            saved={refresh}
          />
        )}
        {moving && (
          <FormDialog
            title={t("move")}
            pending={working}
            onCancel={() => {
              setMoving(false);
              setFailed(undefined);
              setTarget("");
            }}
            submitLabel={t("move")}
            onConfirm={() =>
              void act(() =>
                move({
                  variables: { ids: selected, parentId: target || null },
                }),
              )
            }
          >
            <p className="text-muted-foreground text-sm">
              {t("selected", { count: selected.length })}
            </p>
            <LabelGroupSelect
              groups={groups}
              moving
              value={target}
              onChange={setTarget}
              disabled={working}
            />
            {failed && <p role="alert">{t("conflict")}</p>}
          </FormDialog>
        )}
        <Card>
          <CardContent>
            {loading && !labels.length && <QueryLoading />}
            {error && <ListReadError error={error} retry={refetch} />}
            {failed && !moving && (
              <p role="alert" className="text-destructive text-sm">
                {failed === "delete_failed"
                  ? t("delete_failed")
                  : t("conflict")}
              </p>
            )}
            {!error && (!loading || labels.length > 0) && (
              <LabelTree
                labels={labels}
                groups={groups}
                selected={selected}
                onSelect={setSelected}
                onMove={() => {
                  setFailed(undefined);
                  setMoving(true);
                }}
                busy={busy}
                save={
                  canUpdate
                    ? (node, input) =>
                        act(() => update({ variables: { id: node.id, input } }))
                    : undefined
                }
                actions={actions}
              />
            )}
          </CardContent>
        </Card>
      </PageLayoutSection>
    </SettingsPage>
  );
}
