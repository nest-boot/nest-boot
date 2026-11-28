import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { AgentRequestError, requestAgent } from "./request-agent";
import { ThreadChat } from "./thread-chat";

import type { AgentThread, AgentThreadPage } from "./request-agent";

export function WorkspaceThreads({
  workspaceSlug,
  threadId,
  selectThread,
}: {
  workspaceSlug: string;
  threadId?: string;
  selectThread: (id: string) => void;
}) {
  const { t } = useTranslation("agent");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [threads, setThreads] = useState<
    AgentThreadPage | "denied" | "error" | null
  >(null);
  const [createStatus, setCreateStatus] = useState<
    "idle" | "creating" | "error"
  >("idle");
  const creation = useRef<AbortController>(null);

  useEffect(() => () => creation.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    void requestAgent<AgentThreadPage>(workspaceSlug, `/threads?page=${page}`, {
      signal: controller.signal,
    }).then(
      (result) => {
        if (!controller.signal.aborted) setThreads(result);
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setThreads(
            error instanceof AgentRequestError && error.status === 403
              ? "denied"
              : "error",
          );
        }
      },
    );
    return () => controller.abort();
  }, [page, revision, workspaceSlug]);

  function refreshThreads() {
    setPage(0);
    setRevision((value) => value + 1);
  }

  function changePage(nextPage: number) {
    setThreads(null);
    setPage(nextPage);
  }

  async function createThread() {
    if (creation.current) return;
    const controller = new AbortController();
    creation.current = controller;
    setCreateStatus("creating");
    try {
      const created = await requestAgent<AgentThread>(
        workspaceSlug,
        "/threads",
        {
          method: "POST",
          signal: controller.signal,
        },
      );
      if (controller.signal.aborted) return;
      selectThread(created.id);
      refreshThreads();
      setCreateStatus("idle");
    } catch {
      if (!controller.signal.aborted) setCreateStatus("error");
    } finally {
      creation.current = null;
    }
  }

  if (threads === "denied") return <p>{t("access_denied")}</p>;

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)]">
      <nav aria-label={t("conversations")} className="space-y-3">
        <Button
          variant="outline"
          disabled={
            !threads || threads === "error" || createStatus === "creating"
          }
          onClick={() => void createThread()}
        >
          {t("new_conversation")}
        </Button>
        {createStatus === "error" && (
          <p role="alert">{t("create_conversation_failed")}</p>
        )}
        {threads === null && <p role="status">{t("loading_conversations")}</p>}
        {threads === "error" && (
          <div className="space-y-2">
            <p role="alert">{t("load_conversations_failed")}</p>
            <Button variant="outline" onClick={refreshThreads}>
              {t("retry")}
            </Button>
          </div>
        )}
        {threads && threads !== "error" && (
          <>
            <ul className="space-y-1">
              {threads.threads.map((thread) => (
                <li key={thread.id}>
                  <Button
                    aria-current={threadId === thread.id ? "true" : undefined}
                    variant={threadId === thread.id ? "secondary" : "ghost"}
                    className="w-full justify-start"
                    onClick={() => selectThread(thread.id)}
                  >
                    <span className="truncate">
                      {thread.title || t("untitled_conversation")}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
            {(page > 0 || threads.hasMore) && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => changePage(page - 1)}
                >
                  {t("previous_page")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!threads.hasMore}
                  onClick={() => changePage(page + 1)}
                >
                  {t("next_page")}
                </Button>
              </div>
            )}
          </>
        )}
      </nav>
      <section className="min-w-0 space-y-4">
        <p className="text-muted-foreground">{t("description")}</p>
        {threads && threads !== "error" && threadId ? (
          <ThreadChat
            key={threadId}
            workspaceSlug={workspaceSlug}
            threadId={threadId}
            onThreadUpdated={refreshThreads}
          />
        ) : (
          <p className="text-muted-foreground">{t("choose_conversation")}</p>
        )}
      </section>
    </div>
  );
}
