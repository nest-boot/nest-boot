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
import { useTemporaryFileUpload } from "@/lib/upload-temporary-file";
import {
  CustomFieldInputs,
  useCreateCustomFields,
} from "../components/custom-field-inputs";
import { ConnectionNavigation } from "../components/connection-navigation";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { WorkspaceFilesQuery } from "@/gql/graphql";

const filesQuery = graphql(`
  query WorkspaceFiles($after: String, $used: Boolean) {
    files(first: 20, after: $after, used: $used) {
      edges {
        node {
          id
          filename
          url
          mimeType
          size
          alt
          isUsed
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);
const createFile = graphql(`
  mutation SaveWorkspaceFile($input: CreateFileInput!) {
    createFile(input: $input) {
      id
    }
  }
`);
const updateFile = graphql(`
  mutation UpdateWorkspaceFile($id: ID!, $input: UpdateFileInput!) {
    updateFile(id: $id, input: $input) {
      id
    }
  }
`);
const deleteFile = graphql(`
  mutation DeleteWorkspaceFile($id: ID!) {
    deleteFile(id: $id)
  }
`);

type WorkspaceFile = WorkspaceFilesQuery["files"]["edges"][number]["node"];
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
          {ability.can("read", "File") ? (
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
      used: usage === "all" ? null : usage === "used",
    },
    context,
    fetchPolicy: "no-cache",
  });
  const [remove, { loading: removing }] = useMutation(deleteFile, { context });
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
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setRemoveFailed(false);
    try {
      await remove({ variables: { id: file.id } });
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
        {ability.can("create", "File") && (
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
      {data && (
        <>
          {data.files.edges.length === 0 && <p>{t("empty")}</p>}
          <ul className="divide-y rounded-md border empty:hidden">
            {data.files.edges.map(({ node }) => (
              <li
                key={node.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="min-w-0 space-y-1">
                  <a
                    className="wrap-anywhere underline"
                    href={node.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {node.filename}
                  </a>
                  <p className="text-muted-foreground text-sm">
                    {node.mimeType} · {sizeFormat.format(node.size / 1000)} ·{" "}
                    {node.isUsed ? t("in_use") : t("unused")}
                  </p>
                </div>
                <div className="flex gap-1">
                  {ability.can("update", "File") && (
                    <Button variant="ghost" onClick={() => setEditing(node)}>
                      {t("common:action.edit")}
                    </Button>
                  )}
                  {!node.isUsed && ability.can("delete", "File") && (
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
            pageInfo={data.files.pageInfo}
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
  const upload = useTemporaryFileUpload();
  const fields = useCreateCustomFields(workspace.slug, "FILE", !!file);
  const [create] = useMutation(createFile, { context });
  const [update] = useMutation(updateFile, { context });
  const { pending, failed, submit } = useFormRequest();

  return (
    <form
      className="max-w-xl rounded-md border p-4"
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const filename = formValue(data, "filename");
          const alt = formValue(data, "alt") || null;
          if (file) {
            await update({
              variables: { id: file.id, input: { filename, alt } },
            });
          } else {
            const source = data.get("file");
            if (!(source instanceof File) || !source.name)
              throw new Error("No file selected");
            const customFields = fields.values(data);
            const originalSource = await upload(source);
            await create({
              variables: {
                input: {
                  originalSource,
                  filename: source.name,
                  alt,
                  customFields,
                },
              },
            });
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
          <Input name="file" label={t("select_file")} type="file" required />
        )}
        <Input
          name="alt"
          label={t("alt_text")}
          defaultValue={file?.alt ?? ""}
        />
        {!file && <CustomFieldInputs fields={fields} />}
        {failed && <p role="alert">{t("save_failed")}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={!fields.ready}>
            {pending ? t("common:action.saving") : t("common:action.save")}
          </Button>
          <Button type="button" variant="outline" onClick={close}>
            {t("common:action.cancel")}
          </Button>
        </div>
      </FieldSet>
    </form>
  );
}
