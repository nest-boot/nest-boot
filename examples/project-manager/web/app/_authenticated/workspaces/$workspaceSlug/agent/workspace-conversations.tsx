import { useMutation, useQuery } from "@apollo/client/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { isAccessDenied } from "@/lib/auth-errors";
import {
  agentConversationCreateMutation,
  agentConversations,
  agentRequestContext,
} from "./agent-operations";
import { ConversationChat } from "./conversation-chat";

export function WorkspaceConversations({
  workspaceSlug,
  conversationId,
  selectConversation,
}: {
  workspaceSlug: string;
  conversationId?: string;
  selectConversation: (id: string) => void;
}) {
  const { t } = useTranslation("agent");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [createFailed, setCreateFailed] = useState(false);
  const creation = useRef<AbortController>(null);
  const context = agentRequestContext(workspaceSlug);
  const { data, loading, error, refetch } = useQuery(agentConversations, {
    variables: { after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });
  const [agentConversationCreate, { loading: creating }] = useMutation(
    agentConversationCreateMutation,
  );

  useEffect(() => () => creation.current?.abort(), []);

  function refreshConversations() {
    if (cursors.length > 1) {
      setCursors([null]);
    } else {
      void refetch().catch(() => undefined);
    }
  }

  async function createConversation() {
    if (creation.current) return;
    const controller = new AbortController();
    creation.current = controller;
    setCreateFailed(false);
    try {
      const { data } = await agentConversationCreate({
        context: { ...context, fetchOptions: { signal: controller.signal } },
      });
      if (controller.signal.aborted) return;
      if (!data) {
        setCreateFailed(true);
        return;
      }
      selectConversation(data.agentConversationCreate.id);
      refreshConversations();
    } catch {
      if (!controller.signal.aborted) setCreateFailed(true);
    } finally {
      creation.current = null;
    }
  }

  if (isAccessDenied(error)) return <p>{t("access_denied")}</p>;
  const connection = data?.agentConversations;
  const next = connection?.pageInfo.hasNextPage
    ? connection.pageInfo.endCursor
    : null;

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)]">
      <nav aria-label={t("conversations")} className="space-y-3">
        <Button
          variant="outline"
          disabled={loading || !connection || creating}
          onClick={() => void createConversation()}
        >
          {t("new_conversation")}
        </Button>
        {createFailed && <p role="alert">{t("create_conversation_failed")}</p>}
        {loading && !connection && (
          <p role="status">{t("loading_conversations")}</p>
        )}
        {error && (
          <div className="space-y-2">
            <p role="alert">{t("load_conversations_failed")}</p>
            <Button variant="outline" onClick={refreshConversations}>
              {t("retry")}
            </Button>
          </div>
        )}
        {connection && (
          <>
            <ul className="space-y-1">
              {connection.edges.map(({ node: conversation }) => (
                <li key={conversation.id}>
                  <Button
                    aria-current={
                      conversationId === conversation.id ? "true" : undefined
                    }
                    variant={
                      conversationId === conversation.id ? "secondary" : "ghost"
                    }
                    className="w-full justify-start"
                    onClick={() => selectConversation(conversation.id)}
                  >
                    <span className="truncate">
                      {conversation.title || t("untitled_conversation")}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
            {(cursors.length > 1 || next) && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loading || cursors.length === 1}
                  onClick={() => setCursors((current) => current.slice(0, -1))}
                >
                  {t("previous_page")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loading || !next}
                  onClick={() =>
                    next && setCursors((current) => [...current, next])
                  }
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
        {conversationId ? (
          <ConversationChat
            key={conversationId}
            workspaceSlug={workspaceSlug}
            conversationId={conversationId}
            onConversationUpdated={refreshConversations}
          />
        ) : (
          <p className="text-muted-foreground">{t("choose_conversation")}</p>
        )}
      </section>
    </div>
  );
}
