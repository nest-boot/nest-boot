import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { FieldSet } from "@/components/ui/field";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { createAbilitySubject } from "@/lib/ability";
import { ConnectionNavigation } from "../../../components/connection-navigation";
import { FileLinks } from "../../../components/file-links";
import { Markdown } from "../../../components/markdown";
import { MarkdownField } from "../../../components/markdown-field";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../../../components/workspace-form";
import { useAuthWorkspaceMemberContext } from "../../../contexts/auth-workspace-member-context";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";

const commentsQuery = graphql(`
  query IssueComments($issueId: ID!, $after: String, $showFiles: Boolean!) {
    issue(id: $issueId) {
      id
      comments(first: 15, after: $after) {
        edges {
          node {
            id
            body
            createdAt
            createdBy {
              id
              name
            }
            bodyFiles(first: 20) @include(if: $showFiles) {
              edges {
                node {
                  id
                  filename
                  url
                }
              }
            }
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

const commentCreateMutation = graphql(`
  mutation CommentCreate($input: CommentCreateInput!) {
    commentCreate(input: $input) {
      id
    }
  }
`);
const commentUpdateMutation = graphql(`
  mutation CommentUpdate($id: ID!, $input: CommentUpdateInput!) {
    commentUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const commentDeleteMutation = graphql(`
  mutation CommentDelete($id: ID!) {
    commentDelete(id: $id)
  }
`);

export function IssueComments({
  issueId,
  writable,
  onCreated,
}: {
  issueId: string;
  writable: boolean;
  onCreated?: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const member = useAuthWorkspaceMemberContext();
  const ability = useAbility();
  const canRead = ability.can("read", "Comment");
  const canModerate = ability.can(
    "update",
    createAbilitySubject("Workspace", workspace),
  );
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error, refetch } = useQuery(commentsQuery, {
    variables: {
      issueId,
      after: cursors.at(-1),
      showFiles: ability.can("read", "WorkspaceFile"),
    },
    context,
    fetchPolicy: "no-cache",
    skip: !canRead,
  });
  const [commentDelete, { loading: removing }] = useMutation(
    commentDeleteMutation,
    {
      context,
    },
  );
  const page = data?.issue.comments;
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  async function removeComment(id: string) {
    const confirmed = await alertDialog({
      title: t("comment_delete_title"),
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setRemoveFailed(false);
    try {
      await commentDelete({ variables: { id } });
      await refetch();
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-medium">{t("comments")}</h2>
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p role="alert">{t("comment_load_failed")}</p>}
      {removeFailed && <p role="alert">{t("comment_save_failed")}</p>}
      {page && (
        <>
          {page.edges.length === 0 && cursors.length === 1 && (
            <p>{t("no_comments")}</p>
          )}
          <ul className="space-y-3">
            {page.edges.map(({ node }) => {
              const own = node.createdBy?.id === member.id;
              return (
                <li
                  key={node.id}
                  className="min-w-0 space-y-2 rounded-md border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      {node.createdBy?.name ?? t("comment_author_unknown")}
                      {" · "}
                      <time dateTime={node.createdAt}>
                        {dateFormat.format(new Date(node.createdAt))}
                      </time>
                    </span>
                    <div className="flex gap-1">
                      {writable && own && ability.can("update", "Comment") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditing(node.id)}
                        >
                          {t("common:action.edit")}
                        </Button>
                      )}
                      {writable &&
                        (own || canModerate) &&
                        ability.can("delete", "Comment") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={removing}
                            onClick={() => void removeComment(node.id)}
                          >
                            {t("common:action.delete")}
                          </Button>
                        )}
                    </div>
                  </div>
                  {editing === node.id ? (
                    <CommentEditor
                      issueId={issueId}
                      comment={node}
                      onCancel={() => setEditing(undefined)}
                      onSaved={async () => {
                        setEditing(undefined);
                        await refetch();
                      }}
                    />
                  ) : (
                    <Markdown>{node.body}</Markdown>
                  )}
                  {node.bodyFiles && node.bodyFiles.edges.length > 0 && (
                    <FileLinks
                      files={node.bodyFiles.edges.map(({ node: file }) => file)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <ConnectionNavigation
            cursors={cursors}
            setCursors={setCursors}
            pageInfo={page.pageInfo}
          />
        </>
      )}
      {writable && ability.can("create", "Comment") && (
        <CommentEditor
          key={revision}
          issueId={issueId}
          onSaved={async () => {
            setRevision((previous) => previous + 1);
            if (canRead) await refetch();
            await onCreated?.();
          }}
        />
      )}
    </section>
  );
}

function CommentEditor({
  issueId,
  comment,
  onSaved,
  onCancel,
}: {
  issueId: string;
  comment?: { id: string; body: string };
  onSaved: () => Promise<void>;
  onCancel?: () => void;
}) {
  const { t } = useTranslation(["issue", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const context = workspaceRequest(workspace.slug);
  const { pending, failed, submit } = useFormRequest();
  const [uploading, setUploading] = useState(false);
  const [commentCreate] = useMutation(commentCreateMutation, { context });
  const [commentUpdate] = useMutation(commentUpdateMutation, { context });
  return (
    <form
      onSubmit={(event) => {
        if (uploading) {
          event.preventDefault();
          return;
        }
        void submit(event, async (data) => {
          const body = formValue(data, "body");
          if (comment)
            await commentUpdate({
              variables: { id: comment.id, input: { body } },
            });
          else await commentCreate({ variables: { input: { issueId, body } } });
          await onSaved();
        });
      }}
    >
      <FieldSet disabled={pending}>
        <MarkdownField
          name="body"
          label={t("comment_body")}
          initialValue={comment?.body}
          required
          canUpload={ability.can("create", "WorkspaceFile")}
          onUploading={setUploading}
        />
        {failed && <p role="alert">{t("comment_save_failed")}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={uploading}>
            {comment ? t("common:action.save") : t("comment_post")}
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              {t("common:action.cancel")}
            </Button>
          )}
        </div>
      </FieldSet>
    </form>
  );
}
