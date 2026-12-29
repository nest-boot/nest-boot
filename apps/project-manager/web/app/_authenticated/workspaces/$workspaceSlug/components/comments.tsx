import { skipToken, useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Reply, Trash2 } from "lucide-react";
import { RelativeTime } from "@/components/relative-time.js";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Avatar, AvatarFallback } from "@/components/thread-ui/avatar/index.js";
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
import { CommentComposer } from "./comment-composer.js";
import { workspaceRequest } from "./workspace-form";
import type { ReactNode } from "react";
import type { IssueThreadItemFragment } from "@/gql/graphql.js";

type Discussion = {
  subject: "IssueComment" | "ProjectComment";
  ownerId: string;
  writable: boolean;
  onCreated?: () => Promise<void>;
};
type ThreadItem = Pick<
  IssueThreadItemFragment,
  "id" | "createdAt" | "createdBy" | "body"
> & {
  children?: ReplyPage;
};
type ReplyPage = {
  edges: Array<{ node: ThreadItem }>;
  pageInfo: { hasPreviousPage: boolean; startCursor: string | null };
};
type ThreadProps = {
  discussion: Discussion;
  level: number;
  refresh: () => Promise<unknown>;
  refreshLatest?: () => Promise<unknown>;
};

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
      <CardContent className="empty:hidden">
        <DiscussionPage key={props.ownerId} {...props} />
      </CardContent>
    </Card>
  );
}

function DiscussionPage(discussion: Discussion) {
  const { subject, ownerId, writable, onCreated } = discussion;
  const { t } = useTranslation(["comment", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [revision, setRevision] = useState(0);
  const { data, loading, error, refetch } = useQuery(
    commentDocuments[subject].roots,
    {
      variables: { id: ownerId, after: cursors.at(-1) },
      context: workspaceRequest(workspace.slug),
      fetchPolicy: "no-cache",
    },
  );
  const page = data?.source?.page;
  const canPost = writable && ability.can("create", subject);
  async function refresh() {
    const result = await refetch();
    if (!result.data?.source?.page.edges.length && cursors.length > 1)
      setCursors(cursors.slice(0, -1));
  }

  if (
    !canPost &&
    !page?.edges.length &&
    cursors.length === 1 &&
    !loading &&
    !error
  )
    return null;
  return (
    <div className="space-y-4">
      {loading && !page && <p role="status">{t("common:query.loading")}</p>}
      {error && <p role="alert">{t("load_failed")}</p>}
      {page && (
        <CommentList
          discussion={discussion}
          level={1}
          refresh={refresh}
          edges={page.edges}
          pagination={
            <ConnectionNavigation
              cursors={cursors}
              setCursors={setCursors}
              pageInfo={page.pageInfo}
            />
          }
        />
      )}
      {canPost && (
        <CommentEditor
          key={revision}
          subject={subject}
          ownerId={ownerId}
          onSaved={async () => {
            setRevision((previous) => previous + 1);
            await refreshAfterMutation(async () => {
              await refresh();
              await onCreated?.();
            });
          }}
        />
      )}
    </div>
  );
}

function ReplyList({
  page,
  parentId,
  ...props
}: ThreadProps & { page: ReplyPage; parentId: string }) {
  const { t } = useTranslation("comment");
  const workspace = useSelectedWorkspaceContext();
  const [loadEarlier, setLoadEarlier] = useState(false);
  const before = page.pageInfo.hasPreviousPage && page.pageInfo.startCursor;
  const { data, loading, error, refetch } = useQuery(
    commentDocuments[props.discussion.subject].replies,
    loadEarlier && before
      ? {
          variables: { id: parentId, before },
          fetchPolicy: "no-cache",
          context: workspaceRequest(workspace.slug),
        }
      : skipToken,
  );
  const earlier = data?.source?.page;
  return (
    <>
      {before &&
        (earlier ? (
          <ReplyList
            {...props}
            page={earlier}
            parentId={parentId}
            refresh={refetch}
            refreshLatest={props.refreshLatest ?? props.refresh}
          />
        ) : (
          <div>
            {error && <p role="alert">{t("load_failed")}</p>}
            <Button
              size="xs"
              variant="ghost"
              className="-ms-[calc(--spacing(2.5)+1px)]"
              loading={loading}
              onClick={() => {
                if (loadEarlier) void refetch().catch(() => undefined);
                else setLoadEarlier(true);
              }}
            >
              {t("load_more_replies")}
            </Button>
          </div>
        ))}
      <CommentList {...props} edges={page.edges} />
    </>
  );
}

function CommentList({
  discussion,
  level,
  refresh,
  refreshLatest,
  edges,
  pagination,
}: ThreadProps & { edges: ReplyPage["edges"]; pagination?: ReactNode }) {
  const { subject, ownerId, writable, onCreated } = discussion;
  const { t } = useTranslation(["comment", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const member = useAuthWorkspaceMemberContext();
  const ability = useAbility();
  const canPost = writable && ability.can("create", subject);
  const [editing, setEditing] = useState<string>();
  const [replying, setReplying] = useState<string>();
  const [removeFailed, setRemoveFailed] = useState(false);
  const [commentDelete, { loading: removing }] = useMutation(
    commentDocuments[subject].remove,
    {
      context: workspaceRequest(workspace.slug),
    },
  );
  const busy = removing || editing !== undefined || replying !== undefined;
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
      await refreshAfterMutation(refresh);
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <>
      {removeFailed && <p role="alert">{t("save_failed")}</p>}
      {edges.length > 0 && (
        <ul className={level > 1 ? "space-y-3" : "space-y-5"}>
          {edges.map(({ node }) => {
            const author = node.createdBy?.name || t("author_unknown");
            const own = node.createdBy?.id === member.id;
            return (
              <li key={node.id} className="min-w-0 space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <Avatar size="sm" aria-hidden>
                    <AvatarFallback>{Array.from(author)[0]}</AvatarFallback>
                  </Avatar>
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                    <span className="truncate font-medium">{author}</span>
                    <RelativeTime
                      className="text-muted-foreground text-xs"
                      value={node.createdAt}
                      timeZone={workspace.timezone}
                    />
                  </span>
                  <div className="text-muted-foreground flex shrink-0">
                    {canPost && (
                      <Button
                        size="icon-xs"
                        aria-label={t("reply")}
                        title={t("reply")}
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setReplying(node.id)}
                      >
                        <Reply aria-hidden />
                      </Button>
                    )}
                    {writable && own && ability.can("update", subject) && (
                      <Button
                        size="icon-xs"
                        aria-label={t("common:action.edit")}
                        title={t("common:action.edit")}
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setEditing(node.id)}
                      >
                        <Pencil aria-hidden />
                      </Button>
                    )}
                    {writable &&
                      (own || ability.can("manage", subject)) &&
                      ability.can("delete", subject) && (
                        <Button
                          size="icon-xs"
                          aria-label={t("common:action.delete")}
                          title={t("common:action.delete")}
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void removeComment(node.id)}
                        >
                          <Trash2 aria-hidden />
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
                      await refreshAfterMutation(refresh);
                    }}
                  />
                ) : (
                  <Markdown>{node.body}</Markdown>
                )}
                {ability.can("read", "WorkspaceFile") &&
                  node.body.includes("![") && (
                    <CommentFiles
                      key={node.body}
                      id={node.id}
                      subject={subject}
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
                      await refreshAfterMutation(async () => {
                        // Replies to third-level comments join the newest page of siblings.
                        await (level === 3 && refreshLatest
                          ? refreshLatest()
                          : refresh());
                        await onCreated?.();
                      });
                    }}
                  />
                )}
                {level < 3 &&
                  node.children &&
                  node.children.edges.length > 0 && (
                    <div className="space-y-2 ps-4 sm:ps-8">
                      <ReplyList
                        discussion={discussion}
                        level={level + 1}
                        page={node.children}
                        parentId={node.id}
                        refresh={refresh}
                      />
                    </div>
                  )}
              </li>
            );
          })}
        </ul>
      )}
      {!busy && pagination}
    </>
  );
}

function CommentFiles({
  subject,
  id,
}: {
  subject: Discussion["subject"];
  id: string;
}) {
  const workspace = useSelectedWorkspaceContext();
  const { t } = useTranslation("comment");
  const { data, error } = useQuery(commentDocuments[subject].files, {
    variables: { id },
    context: workspaceRequest(workspace.slug),
    fetchPolicy: "no-cache",
  });
  if (error) return <p role="alert">{t("load_failed")}</p>;
  const files = data?.source?.bodyFiles.edges;
  return files?.length ? (
    <FileLinks files={files.map(({ node }) => node)} />
  ) : null;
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
  const workspace = useSelectedWorkspaceContext();
  const ability = useAbility();
  const context = workspaceRequest(workspace.slug);
  const documents = commentDocuments[subject];
  const [commentCreate] = useMutation(documents.create, { context });
  const [commentUpdate] = useMutation(documents.update, { context });
  return (
    <CommentComposer
      initialValue={comment?.body}
      reply={!!parentId}
      canUpload={ability.can("create", "WorkspaceFile")}
      onCancel={onCancel}
      onSave={async (body) => {
        if (comment)
          await commentUpdate({ variables: { id: comment.id, body } });
        else
          await commentCreate({ variables: { id: ownerId, parentId, body } });
        await onSaved();
      }}
    />
  );
}
