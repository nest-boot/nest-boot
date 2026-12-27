import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getListSearch, hasListFilters } from "@/lib/graphql-connection.js";
import { InlineEditor } from "@/components/form/inline-editor.js";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import {
  ListEmpty,
  ListReadError,
  QueryLoading,
} from "@/components/query-feedback.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { fileSearchSchema } from "@/schemas/file-search-schema.js";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import {
  DataTable,
  createDataTableColumnHelper,
} from "@/components/thread-ui/data-table/index.js";
import { FilePicker } from "../components/file-picker.js";
import { useWorkspaceFileCreate } from "../components/use-workspace-file-create";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { WorkspaceFilesQuery } from "@/gql/graphql";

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
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const sort = useListSort(["CREATED_AT", "FILENAME"]);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<WorkspaceFile | null>();
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error, refetch } = useQuery(filesQuery, {
    variables: {
      after: cursors.at(-1),
      ...search,
    },
    context,
    fetchPolicy: "no-cache",
  });
  const [workspaceFileDelete, { loading: removing }] = useMutation(
    workspaceFileDeleteMutation,
    { context },
  );
  const files = data?.currentWorkspace?.files;
  const columns = createDataTableColumnHelper<WorkspaceFile>();
  const next = files?.pageInfo.hasNextPage ? files.pageInfo.endCursor : null;
  const busy = editing !== undefined || removing;
  const canEdit = ability.can("update", "WorkspaceFile");
  const canDelete = ability.can("delete", "WorkspaceFile");
  const sizeFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: "unit",
    unit: "kilobyte",
    maximumFractionDigits: 1,
  });

  async function refresh() {
    setCursors([null]);
    await refreshAfterMutation(() => refetch({ after: null }), {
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
      title={t("title")}
      primaryAction={
        ability.can("create", "WorkspaceFile")
          ? {
              label: t("new_file"),
              disabled: editing !== undefined || removing,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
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
          <Card>
            <CardContent>
              <div className="space-y-3">
                <DataFilter
                  filters={[
                    {
                      type: "checkbox",
                      field: "used",
                      label: t("usage"),
                      operators: ["$eq"],
                      checkedLabel: t("in_use"),
                      uncheckedLabel: t("unused"),
                    },
                  ]}
                  sort={sort}
                  loading={loading}
                  search={{
                    "aria-label": t("search_files"),
                    placeholder: t("search_files"),
                  }}
                  value={{
                    query: search.query ?? "",
                    filter: search.filter ?? {},
                    orderBy: search.orderBy,
                  }}
                  onChange={(value) => {
                    setCursors([null]);
                    void navigate({
                      replace: true,
                      search: getListSearch(fileSearchSchema, value),
                    });
                  }}
                />
                {loading && <QueryLoading />}
                {error && <ListReadError error={error} retry={refetch} />}
                {removeFailed && <p role="alert">{t("delete_failed")}</p>}
                {files && (
                  <DataTable
                    locale={i18n.resolvedLanguage}
                    data={files.edges.map(({ node }) => node)}
                    getRowId={(row) => row.id}
                    empty={
                      <ListEmpty
                        filtered={hasListFilters(search)}
                        title={t("empty")}
                      />
                    }
                    columns={columns.columns([
                      columns.column("filename", {
                        listSlot: "primary",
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
                        listSlot: "secondary",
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
                    ])}
                    rowActions={
                      canEdit || canDelete
                        ? ({ original }) => [
                            ...(canEdit
                              ? [
                                  {
                                    label: t("common:action.edit"),
                                    disabled: busy,
                                    onClick: () => setEditing(original),
                                  },
                                ]
                              : []),
                            ...(canDelete
                              ? [
                                  {
                                    label: t("common:action.delete"),
                                    disabled: busy,
                                    onClick: () => removeFile(original),
                                  },
                                ]
                              : []),
                          ]
                        : undefined
                    }
                    pagination={{
                      hasPreviousPage: cursors.length > 1,
                      hasNextPage: !!next,
                      onPreviousPage: () => setCursors(cursors.slice(0, -1)),
                      onNextPage: () => {
                        if (next) setCursors([...cursors, next]);
                      },
                    }}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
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
    <InlineEditor
      pending={pending}
      dirty={!!selectedFile || !!pendingFile}
      className="max-w-xl"
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const filename = formValue(data, "filename");
          const alt = formValue(data, "alt") || null;
          if (file) {
            await workspaceFileUpdate({
              variables: { id: file.id, input: { filename, alt } },
            });
          } else {
            await workspaceFileCreate(selectedFile, alt);
          }
          await saved();
        })
      }
    >
      <Card>
        <CardContent>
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
            </FormLayout>
            {failed && (
              <p role="alert">
                {pendingFile ? t("import_accepted") : t("save_failed")}
              </p>
            )}
          </FieldSet>
        </CardContent>
        <CardFooter>
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={pending || (!file && !selectedFile && !pendingFile)}
            >
              {pending
                ? t("common:action.saving")
                : pendingFile
                  ? t("check_status")
                  : t("common:action.save")}
            </Button>
            <Button
              type="button"
              disabled={pending}
              variant="outline"
              onClick={close}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </InlineEditor>
  );
}
