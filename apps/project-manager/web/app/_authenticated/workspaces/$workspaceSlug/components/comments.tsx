import { useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { useAuthWorkspaceMemberContext } from "../contexts/auth-workspace-member-context";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import {
  IssueCommentDocuments,
  ProjectCommentDocuments,
} from "./comment-documents";
import { ConnectionNavigation } from "./connection-navigation";
import { FileLinks } from "./file-links";
import { Markdown } from "./markdown";
import { MarkdownField } from "./markdown-field";
import { formValue, useFormRequest, workspaceRequest } from "./workspace-form";
import type {
  IssueThreadItemFragment,
  ProjectThreadItemFragment,
} from "@/gql/graphql";
import type { TypedDocumentNode } from "@apollo/client";

type Discussion = {
  subject: "IssueComment" | "ProjectComment";
  ownerId: string;
  writable: boolean;
  onCreated?: () => Promise<void>;
};
type ThreadItem = IssueThreadItemFragment | ProjectThreadItemFragment;
type PageQuery = TypedDocumentNode<
  {
    source?: {
      page: {
        edges: Array<{ node: ThreadItem }>;
        pageInfo: { hasNextPage: boolean; endCursor?: string | null };
      };
    } | null;
  },
  { id: string; after?: string | null; showFiles: boolean }
>;

const commentDocuments = {
  IssueComment: IssueCommentDocuments,
  ProjectComment: ProjectCommentDocuments,
};

export function Comments(props: Discussion) {
  const { t } = useTranslation("comment");
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("title")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DiscussionPage {...props} level={1} />
      </CardContent>
    </Card>
  );
}

function DiscussionPage({
  level,
  parentId,
  onEmpty,
  ...discussion
}: Discussion & { level: number; parentId?: string; onEmpty?: () => void }) {
  const { subject, ownerId, writable, onCreated } = discussion;
  const { t, i18n } = useTranslation(["comment", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const member = useAuthWorkspaceMemberContext();
  const ability = useAbility();
  const canPost = writable && ability.can("create", subject);
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<string>();
  const [replying, setReplying] = useState<string>();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [revision, setRevision] = useState(0);
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const docs = commentDocuments[subject];
  const query: PageQuery = parentId ? docs.replies : docs.roots;
  const { client, data, loading, error, refetch } = useQuery(query, {
    variables: {
      id: parentId ?? ownerId,
      after: cursors.at(-1),
      showFiles: ability.can("read", "WorkspaceFile"),
    },
    context,
    fetchPolicy: "no-cache",
  });
  const [commentDelete, { loading: removing }] = useMutation(docs.remove, {
    context,
  });
  const page = data?.source?.page;
  const busy = removing || editing !== undefined || replying !== undefined;
  const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  async function removeComment(id: string) {
    const confirmed = await alertDialog({
      title: t("delete_title"),
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setRemoveFailed(false);
    try {
      await commentDelete({ variables: { id } });
      await refreshAfterMutation(async () => {
        const result = await refetch();
        if (!result.data?.source?.page.edges.length) {
          if (cursors.length > 1) setCursors(cursors.slice(0, -1));
          else onEmpty?.();
        }
      });
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <div className="space-y-3">
      {loading && <p role="status">{t("common:query.loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {removeFailed && <p role="alert">{t("save_failed")}</p>}
      {page && (
        <>
          {!parentId && page.edges.length === 0 && cursors.length === 1 && (
            <p>{t("empty")}</p>
          )}
          <ul className="space-y-3">
            {page.edges.map(({ node }) => {
              const own = node.createdBy?.id === member.id;
              const open = expanded[node.id];
              return (
                <li
                  key={node.id}
                  className={
                    parentId
                      ? "min-w-0 space-y-2 border-l-2 pl-3"
                      : "min-w-0 space-y-2 border-b pb-3 last:border-0 last:pb-0"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      {node.createdBy?.name ?? t("author_unknown")}
                      {" · "}
                      <time dateTime={node.createdAt}>
                        {dateFormat.format(new Date(node.createdAt))}
                      </time>
                    </span>
                    <div className="flex gap-1">
                      {canPost && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setReplying(node.id)}
                        >
                          {t("reply")}
                        </Button>
                      )}
                      {writable && own && ability.can("update", subject) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setEditing(node.id)}
                        >
                          {t("common:action.edit")}
                        </Button>
                      )}
                      {writable &&
                        (own || ability.can("manage", subject)) &&
                        ability.can("delete", subject) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void removeComment(node.id)}
                          >
                            {t("common:action.delete")}
                          </Button>
                        )}
                    </div>
                  </div>
                  {editing === node.id ? (
                    <CommentEditor
                      subject={subject}
                      ownerId={ownerId}
                      comment={node}
                      onCancel={() => setEditing(undefined)}
                      onSaved={async () => {
                        setEditing(undefined);
                        await refreshAfterMutation(refetch);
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
                  {replying === node.id && (
                    <CommentEditor
                      subject={subject}
                      ownerId={ownerId}
                      parentId={node.id}
                      onCancel={() => setReplying(undefined)}
                      onSaved={async () => {
                        setReplying(undefined);
                        if (level < 3 && !open)
                          setExpanded((prev) => ({ ...prev, [node.id]: true }));
                        await refreshAfterMutation(async () => {
                          if (level === 3) {
                            await refetch();
                          } else if (open && node.hasChildren) {
                            await client.refetchQueries({
                              include: [docs.replies],
                              onQueryUpdated: (query) =>
                                query.variables.id === node.id
                                  ? query.refetch()
                                  : false,
                            });
                          } else {
                            if (!node.hasChildren) await refetch();
                          }
                          await onCreated?.();
                        });
                      }}
                    />
                  )}
                  {level < 3 && node.hasChildren && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-expanded={!!open}
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [node.id]: !open }))
                        }
                      >
                        {open ? t("hide_replies") : t("show_replies")}
                      </Button>
                      {open && (
                        <DiscussionPage
                          {...discussion}
                          parentId={node.id}
                          level={level + 1}
                          onEmpty={() => void refetch()}
                        />
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {!busy && (
            <ConnectionNavigation
              cursors={cursors}
              setCursors={setCursors}
              pageInfo={page.pageInfo}
            />
          )}
        </>
      )}
      {!parentId && canPost && (
        <CommentEditor
          key={revision}
          subject={subject}
          ownerId={ownerId}
          onSaved={async () => {
            setRevision((previous) => previous + 1);
            await refreshAfterMutation(async () => {
              await refetch();
              await onCreated?.();
            });
          }}
        />
      )}
    </div>
  );
}

function CommentEditor({
  ownerId,
  subject,
  parentId,
  comment,
  onSaved,
  onCancel,
}: {
  ownerId: string;
  subject: Discussion["subject"];
  parentId?: string;
  comment?: { id: string; body: string };
  onSaved: () => Promise<void>;
  onCancel?: () => void;
}) {
  const { t } = useTranslation(["comment", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const context = workspaceRequest(workspace.slug);
  const { pending, failed, submit } = useFormRequest();
  const [uploading, setUploading] = useState(false);
  const documents = commentDocuments[subject];
  const [commentCreate] = useMutation(documents.create, { context });
  const [commentUpdate] = useMutation(documents.update, { context });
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
              variables: { id: comment.id, body },
            });
          else
            await commentCreate({ variables: { id: ownerId, parentId, body } });
          await onSaved();
        });
      }}
    >
      <FieldSet disabled={pending}>
        <MarkdownField
          name="body"
          label={parentId ? t("reply_body") : t("body")}
          initialValue={comment?.body}
          required
          canUpload={ability.can("create", "WorkspaceFile")}
          onUploading={setUploading}
        />
        {failed && <p role="alert">{t("save_failed")}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={uploading}>
            {comment
              ? t("common:action.save")
              : parentId
                ? t("post_reply")
                : t("post")}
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
