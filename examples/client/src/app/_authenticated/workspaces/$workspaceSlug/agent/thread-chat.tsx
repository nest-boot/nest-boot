import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { requestAgent } from "./request-agent";
import { WorkspaceChat } from "./workspace-chat";

import type { AgentHistory } from "./request-agent";

export function ThreadChat({
  workspaceSlug,
  threadId,
  onThreadUpdated,
}: {
  workspaceSlug: string;
  threadId: string;
  onThreadUpdated: () => void;
}) {
  const { t } = useTranslation("agent");
  const [history, setHistory] = useState<AgentHistory | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void requestAgent<AgentHistory>(
      workspaceSlug,
      `/threads/${encodeURIComponent(threadId)}/messages`,
      { signal: controller.signal },
    ).then(
      (result) => {
        if (!controller.signal.aborted) setHistory(result);
      },
      () => {
        if (!controller.signal.aborted) setHistory("error");
      },
    );
    return () => controller.abort();
  }, [attempt, threadId, workspaceSlug]);

  if (!history) return <p role="status">{t("loading_conversation")}</p>;
  if (history === "error") {
    return (
      <div className="space-y-2">
        <p role="alert">{t("load_history_failed")}</p>
        <Button
          variant="outline"
          onClick={() => {
            setHistory(null);
            setAttempt(attempt + 1);
          }}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }
  return (
    <WorkspaceChat
      workspaceSlug={workspaceSlug}
      threadId={threadId}
      history={history}
      onThreadUpdated={onThreadUpdated}
    />
  );
}
