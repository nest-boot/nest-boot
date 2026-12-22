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
import { Select } from "@/components/thread-ui/select";
import { FieldSet } from "@/components/ui/field";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { useWorkspaceFileCreate } from "../components/use-workspace-file-create";
import { ConnectionNavigation } from "../components/connection-navigation";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { WorkspaceFilesQuery } from "@/gql/graphql";

const filesQuery = graphql(`
  query WorkspaceFiles($after: String, $filter: WorkspaceFileFilter) {
    currentWorkspace {
      id
      files(first: 20, after: $after, filter: $filter) {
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
type Usage = "all" | "used" | "unused";

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/files/",
)({
  component: FilesPage,
});

function FilesPage() {
  const { t } = useTranslation("file");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  return (
    <Page title={t("title")}>
      <PageLayout>
        <PageLayoutSection>
          {ability.can("read", "WorkspaceFile") ? (
            <WorkspaceFiles key={workspace.id} />
          ) : (
            <p>{t("read_denied")}</p>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function WorkspaceFiles() {
  const { t, i18n } = useTranslation(["file", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [usage, setUsage] = useState<Usage>("all");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<WorkspaceFile | null>();
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error, refetch } = useQuery(filesQuery, {
    variables: {
      after: cursors.at(-1),
      filter: usage === "all" ? null : { used: usage === "used" },
    },
    context,
    fetchPolicy: "no-cache",
  });
  const [workspaceFileDelete, { loading: removing }] = useMutation(
    workspaceFileDeleteMutation,
    { context },
  );
  const files = data?.currentWorkspace?.files;
  const sizeFormat = new Intl.NumberFormat(i18n.resolvedLanguage, {
    style: "unit",
    unit: "kilobyte",
    maximumFractionDigits: 1,
  });

  async function refresh() {
    setCursors([null]);
    await refetch({ after: null });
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Select<Usage>
          label={t("usage")}
          className="w-auto min-w-40"
          value={usage}
          items={[
            { value: "all", label: t("all_files") },
            { value: "used", label: t("in_use") },
            { value: "unused", label: t("unused") },
          ]}
          onValueChange={(value) => {
            if (value) {
              setCursors([null]);
              setUsage(value);
            }
          }}
        />
        {ability.can("create", "WorkspaceFile") && (
          <Button onClick={() => setEditing(null)}>{t("new_file")}</Button>
        )}
      </div>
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
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {removeFailed && <p role="alert">{t("delete_failed")}</p>}
      {files && (
        <>
          {files.edges.length === 0 && <p>{t("empty")}</p>}
          <ul className="divide-y rounded-md border empty:hidden">
            {files.edges.map(({ node }) => (
              <li
                key={node.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0 space-y-1">
                  <a
                    className="wrap-anywhere underline"
                    href={node.url ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {node.filename}
                  </a>
                  <p className="text-muted-foreground text-sm">
                    {node.mimeType} ·{" "}
                    {node.size == null
                      ? null
                      : sizeFormat.format(node.size / 1000)}{" "}
                    · {node.used ? t("in_use") : t("unused")}
                  </p>
                </div>
                <div className="flex gap-1">
                  {ability.can("update", "WorkspaceFile") && (
                    <Button variant="ghost" onClick={() => setEditing(node)}>
                      {t("common:action.edit")}
                    </Button>
                  )}
                  {ability.can("delete", "WorkspaceFile") && (
                    <Button
                      variant="ghost"
                      disabled={removing}
                      onClick={() => void removeFile(node)}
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
            pageInfo={files.pageInfo}
          />
        </>
      )}
    </div>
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
  const { workspaceFileCreate, pendingFile } = useWorkspaceFileCreate();
  const [workspaceFileUpdate] = useMutation(workspaceFileUpdateMutation, {
    context,
  });
  const { pending, failed, submit } = useFormRequest();

  return (
    <form
      className="max-w-xl rounded-md border p-4"
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const filename = formValue(data, "filename");
          const alt = formValue(data, "alt") || null;
          if (file) {
            await workspaceFileUpdate({
              variables: { id: file.id, input: { filename, alt } },
            });
          } else if (pendingFile) {
            await workspaceFileCreate();
          } else {
            const source = data.get("file");
            if (!(source instanceof File) || !source.name)
              throw new Error("No file selected");
            await workspaceFileCreate(source, alt);
          }
          await saved();
        })
      }
    >
      <FieldSet disabled={pending}>
        {file ? (
          <Input
            name="filename"
            label={t("filename")}
            defaultValue={file.filename}
            required
          />
        ) : (
          <Input
            name="file"
            label={t("select_file")}
            type="file"
            required
            disabled={!!pendingFile}
          />
        )}
        <Input
          name="alt"
          label={t("alt_text")}
          defaultValue={file?.alt ?? ""}
          disabled={!!pendingFile}
        />
        {failed && (
          <p role="alert">
            {pendingFile ? t("import_accepted") : t("save_failed")}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit">
            {pending
              ? t("common:action.saving")
              : pendingFile
                ? t("check_status")
                : t("common:action.save")}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            {t("common:action.cancel")}
          </Button>
        </div>
      </FieldSet>
    </form>
  );
}
