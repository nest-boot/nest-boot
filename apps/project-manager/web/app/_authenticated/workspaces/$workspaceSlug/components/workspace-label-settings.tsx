import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineEditor } from "@/components/form/inline-editor.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Textarea } from "@/components/thread-ui/textarea";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { SettingsPage } from "../settings/settings-page.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { ConnectionNavigation } from "./connection-navigation";
import { LabelChip } from "./label-chip";
import { formValue, useFormRequest, workspaceRequest } from "./workspace-form";
import type { TypedDocumentNode } from "@apollo/client";

type LabelInput = { name: string; color: string; description?: string | null };
type Label = LabelInput & { id: string };
type LabelDocuments = {
  list: TypedDocumentNode<
    {
      labels: {
        edges: Array<{ node: Label }>;
        pageInfo: { hasNextPage: boolean; endCursor?: string | null };
      };
    },
    { after?: string | null }
  >;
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
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<Label | null>();
  const [failed, setFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error, refetch } = useQuery(documents.list, {
    variables: { after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });
  const [labelDelete, { loading: removing }] = useMutation(documents.remove, {
    context,
  });

  async function refresh() {
    setCursors([null]);
    await refreshAfterMutation(() => refetch({ after: null }), {
      retryInPage: true,
    });
  }

  async function removeLabel(label: Label) {
    const confirmed = await alertDialog({
      title: t("delete_title", { name: label.name }),
      description: deleteDescription,
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setFailed(false);
    try {
      await labelDelete({ variables: { id: label.id } });
      setEditing(undefined);
      await refresh();
    } catch {
      setFailed(true);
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
              disabled: removing,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayoutSection>
        {editing !== undefined && (
          <LabelForm
            key={editing?.id ?? "new"}
            label={editing}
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
              {failed && <p role="alert">{t("delete_failed")}</p>}
              {data && (
                <>
                  {data.labels.edges.length === 0 && (
                    <Empty title={t("empty")} />
                  )}
                  <ul className="divide-y empty:hidden">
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
                          {ability.can("update", subject) && (
                            <Button
                              variant="ghost"
                              disabled={editing !== undefined || removing}
                              onClick={() => setEditing(node)}
                            >
                              {t("common:action.edit")}
                            </Button>
                          )}
                          {ability.can("delete", subject) && (
                            <Button
                              variant="ghost"
                              disabled={removing || editing !== undefined}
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
          </CardContent>
        </Card>
      </PageLayoutSection>
    </SettingsPage>
  );
}

function LabelForm({
  label,
  documents,
  cancel,
  saved,
}: {
  label: Label | null;
  documents: LabelDocuments;
  cancel: () => void;
  saved: () => Promise<void>;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [labelCreate] = useMutation(documents.create, { context });
  const [labelUpdate] = useMutation(documents.update, { context });
  const { pending, failed, submit } = useFormRequest();
  return (
    <InlineEditor
      pending={pending}
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const input = {
            name: formValue(data, "name"),
            color: formValue(data, "color"),
            description: formValue(data, "description") || null,
          };
          if (label) await labelUpdate({ variables: { id: label.id, input } });
          else await labelCreate({ variables: { input } });
          await saved();
        })
      }
    >
      <Card>
        <CardContent>
          <FieldSet disabled={pending}>
            <FormLayout>
              <FormLayoutItem span="1/2">
                <Input
                  name="name"
                  label={t("name")}
                  defaultValue={label?.name}
                  maxLength={120}
                  required
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <Input
                  name="color"
                  label={t("color")}
                  className="w-24"
                  type="color"
                  defaultValue={label?.color ?? "#64748b"}
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Textarea
                  name="description"
                  label={t("common:field.description")}
                  defaultValue={label?.description ?? ""}
                  maxLength={5000}
                />
              </FormLayoutItem>
            </FormLayout>
            {failed && <p role="alert">{t("save_failed")}</p>}
          </FieldSet>
        </CardContent>
        <CardFooter>
          <div className="flex gap-2">
            <Button type="submit" loading={pending}>
              {t(label ? "common:action.save" : "common:action.create")}
            </Button>
            <Button
              type="button"
              disabled={pending}
              variant="outline"
              onClick={cancel}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </InlineEditor>
  );
}
