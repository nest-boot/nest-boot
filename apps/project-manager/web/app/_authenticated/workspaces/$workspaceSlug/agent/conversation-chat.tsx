import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import {
  agentConversationHistory,
  agentRequestContext,
  toAgentHistory,
} from "./agent-operations";
import { WorkspaceChat } from "./workspace-chat";

export function ConversationChat({
  workspaceSlug,
  conversationId,
  onConversationUpdated,
}: {
  workspaceSlug: string;
  conversationId: string;
  onConversationUpdated: () => void;
}) {
  const { t } = useTranslation("agent");
  const { data, loading, error, refetch } = useQuery(agentConversationHistory, {
    variables: { id: conversationId },
    context: agentRequestContext(workspaceSlug),
    fetchPolicy: "no-cache",
  });
  const history = data?.agentConversation?.messages;
  if (loading) return <p role="status">{t("loading_conversation")}</p>;
  if (error || !history) {
    return (
      <div className="space-y-2">
        <p role="alert">{t("load_history_failed")}</p>
        <Button
          variant="outline"
          onClick={() => void refetch().catch(() => undefined)}
        >
          {t("common:action.retry")}
        </Button>
      </div>
    );
  }
  return (
    <WorkspaceChat
      workspaceSlug={workspaceSlug}
      conversationId={conversationId}
      history={toAgentHistory(history)}
      onConversationUpdated={onConversationUpdated}
    />
  );
}
