import { useMutation } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog } from "@/components/form/form-dialog.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { Page } from "@/components/thread-ui/page/index.js";
import { ResourceCard } from "@/components/resource-card.js";
import { ResourceTable } from "@/components/resource-table.js";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import {
  filePresetFilters,
  fileSearchSchema,
} from "@/schemas/file-search-schema.js";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { graphql } from "@/gql/index.js";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";
import { useWorkspaceBulkActions } from "../hooks/use-workspace-bulk-actions.js";
import { useWorkspaceDataView } from "../hooks/use-workspace-data-view.js";
import { FilePicker } from "../components/file-picker.js";
import { useWorkspaceFileCreate } from "../components/use-workspace-file-create.js";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import type { WorkspaceFilesQuery } from "@/gql/graphql.js";

const filesQuery = graphql(`
  query WorkspaceFiles(
    $after: String
    $filter: WorkspaceFileFilter
    $orderBy: WorkspaceFileOrder!
    $query: String
  ) {
    currentWorkspace {
      id
      files(
        first: 20
        after: $after
        filter: $filter
        orderBy: $orderBy
        query: $query
      ) {
        edges {
          node {
            id
            filename
            url
            mimeType
            size
            alt
            used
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
const workspaceFileUpdateMutation = graphql(`
  mutation WorkspaceFileUpdate($id: ID!, $input: WorkspaceFileUpdateInput!) {
    workspaceFileUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const workspaceFileDeleteMutation = graphql(`
  mutation WorkspaceFileDelete($id: ID!) {
    workspaceFileDelete(id: $id)
  }
`);

type WorkspaceFile = NonNullable<
  WorkspaceFilesQuery["currentWorkspace"]
>["files"]["edges"][number]["node"];

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/files/",
)({
  component: FilesPage,
  validateSearch: fileSearchSchema,
});

function FilesPage() {
  const { t } = useTranslation("file");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  if (!ability.can("read", "WorkspaceFile"))
    return (
      <Page variant="full" title={t("title")}>
        <p>{t("read_denied")}</p>
      </Page>
    );
  return <WorkspaceFiles key={workspace.id} />;
}

function WorkspaceFiles() {
  const { t, i18n } = useTranslation(["file", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const sort = useListSort(["CREATED_AT", "FILENAME"]);
  const [editing, setEditing] = useState<WorkspaceFile | null>();
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const [workspaceFileDelete, { loading: removing }] = useMutation(
    workspaceFileDeleteMutation,
    { context },
  );
  const columns = createDataTableColumnHelper<WorkspaceFile>();
  const busy = editing !== undefined || removing;
  const canEdit = ability.can("update", "WorkspaceFile");
  const canDelete = ability.can("delete", "WorkspaceFile");
  const sizeFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: "unit",
    unit: "kilobyte",
    maximumFractionDigits: 1,
  });

  const bulk = useWorkspaceBulkActions();
  const [bulkPending, setBulkPending] = useState(false);
  const list = useWorkspaceDataView({
    resource: "WORKSPACE_FILE",
    route: Route,
    search: { placeholder: t("search_files") },
    sort,
    viewsDisabled: busy,
    presets: (value) => [
      { id: "all", name: t("common:saved_views.all"), value },
      {
        id: "used",
        name: t("in_use"),
        value: { ...value, filter: filePresetFilters.used },
      },
      {
        id: "unused",
        name: t("unused"),
        value: { ...value, filter: filePresetFilters.unused },
      },
    ],
    filters: [
      {
        type: "checkbox",
        field: "used",
        label: t("usage"),
        operators: ["$eq"],
        checkedLabel: t("in_use"),
        uncheckedLabel: t("unused"),
      },
    ],
    getColumns: () =>
      columns.columns([
        columns.column("filename", {
          listSlot: "title",
          header: t("common:field.filename"),
          render: (props, { row }) => (
            <a
              {...props}
              href={row.original.url ?? undefined}
              target="_blank"
              rel="noreferrer"
              className="wrap-anywhere underline"
            >
              {row.original.filename}
            </a>
          ),
        }),
        columns.column("mimeType", {
          header: t("mime_type"),
        }),
        columns.column("size", {
          header: t("size"),
          render: (props, { row }) => (
            <span {...props}>
              {row.original.size == null
                ? null
                : sizeFormat.format(row.original.size / 1000)}
            </span>
          ),
        }),
        columns.column("used", {
          header: t("usage"),
          render: (props, { row }) => (
            <span {...props}>
              {row.original.used ? t("in_use") : t("unused")}
            </span>
          ),
        }),
      ]),
    async request(
      client,
      { variables: { after, query, orderBy, filter }, context, fetchPolicy },
    ) {
      const { data, error } = await client.query({
        query: filesQuery,
        variables: { after, query, orderBy, filter },
        context,
        fetchPolicy,
      });
      if (!data?.currentWorkspace)
        throw error ?? new Error("Missing workspace files response");
      return data.currentWorkspace.files;
    },
  });

  async function refresh() {
    await refreshAfterMutation(() => list.refresh({ firstPage: true }), {
      retryInPage: true,
    });
  }

  async function removeFile(file: WorkspaceFile) {
    const confirmed = await alertDialog({
      title: t("delete_title", { filename: file.filename }),
      description: file.used ? t("delete_in_use_description") : undefined,
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setRemoveFailed(false);
    try {
      await workspaceFileDelete({ variables: { id: file.id } });
      setEditing(undefined);
      await refresh();
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <Page
      variant="full"
      inert={bulkPending}
      aria-busy={bulkPending}
      title={t("title")}
      primaryAction={
        ability.can("create", "WorkspaceFile")
          ? {
              label: t("new_file"),
              disabled: busy,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          <ResourceCard>
            <ResourceTable
              label={t("title")}
              view={list}
              bulkActions={{
                getJob: bulk.getJob,
                onPendingChange: setBulkPending,
                disabled: busy,
                actions: {
                  delete: canDelete
                    ? bulk.action("workspaceFileBulkDelete")
                    : undefined,
                },
                description: (_, files, all) =>
                  all || files.some((file) => file.used)
                    ? t("bulk_delete_in_use")
                    : t("common:bulk.permanent"),
              }}
              empty={t("empty")}
              feedback={
                removeFailed && <p role="alert">{t("delete_failed")}</p>
              }
              resourceActions={
                canEdit || canDelete
                  ? (file) => [
                      ...(canEdit
                        ? [
                            {
                              label: t("common:action.edit"),
                              disabled: busy,
                              onClick: () => setEditing(file),
                            },
                          ]
                        : []),
                      ...(canDelete
                        ? [
                            {
                              label: t("common:action.delete"),
                              disabled: busy,
                              onClick: () => removeFile(file),
                            },
                          ]
                        : []),
                    ]
                  : undefined
              }
            />
          </ResourceCard>
        </PageLayoutSection>
      </PageLayout>
      {editing !== undefined && (
        <FileForm
          key={editing?.id ?? "new"}
          file={editing}
          close={() => setEditing(undefined)}
          saved={async () => {
            setEditing(undefined);
            await refresh();
          }}
        />
      )}
    </Page>
  );
}

function FileForm({
  file,
  close,
  saved,
}: {
  file: WorkspaceFile | null;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const { t } = useTranslation(["file", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [selectedFile, setSelectedFile] = useState<File>();
  const { workspaceFileCreate, pendingFile } = useWorkspaceFileCreate();
  const [workspaceFileUpdate] = useMutation(workspaceFileUpdateMutation, {
    context,
  });
  const { pending, failed, submit } = useFormRequest();

  return (
    <FormDialog
      size="lg"
      title={file ? t("edit") : t("new_file")}
      submitLabel={
        pending
          ? t("common:action.saving")
          : pendingFile
            ? t("check_status")
            : t("common:action.save")
      }
      disabled={!file && !selectedFile && !pendingFile}
      onCancel={close}
      pending={pending}
      dirty={!!selectedFile || !!pendingFile}
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const filename = formValue(data, "filename");
          const alt = formValue(data, "alt") || null;
          if (file) {
            await workspaceFileUpdate({
              variables: { id: file.id, input: { filename, alt } },
            });
          } else {
            await workspaceFileCreate(
              pendingFile ? undefined : selectedFile,
              alt,
            );
          }
          await saved();
        })
      }
    >
      <FieldSet disabled={pending}>
        <FormLayout>
          <FormLayoutItem>
            {file ? (
              <Input
                name="filename"
                label={t("common:field.filename")}
                defaultValue={file.filename}
                required
              />
            ) : (
              <FilePicker
                label={t("select_file")}
                filename={selectedFile?.name}
                onFile={setSelectedFile}
                disabled={!!pendingFile}
              />
            )}
          </FormLayoutItem>
          <FormLayoutItem>
            <Input
              name="alt"
              label={t("alt_text")}
              defaultValue={file?.alt ?? ""}
              disabled={!!pendingFile}
            />
          </FormLayoutItem>
          {failed && (
            <FormLayoutItem>
              <p role="alert">
                {pendingFile ? t("import_accepted") : t("save_failed")}
              </p>
            </FormLayoutItem>
          )}
        </FormLayout>
      </FieldSet>
    </FormDialog>
  );
}
