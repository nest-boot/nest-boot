import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { Textarea } from "@/components/thread-ui/textarea";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { useAbility } from "@/contexts/ability-context";
import { requestAgent } from "./request-agent";

import type { AgentHistory, AgentMessage } from "./request-agent";
import type { FormEvent } from "react";

export function WorkspaceChat({
  workspaceSlug,
  threadId,
  history,
  onThreadUpdated,
}: {
  workspaceSlug: string;
  threadId: string;
  history: AgentHistory;
  onThreadUpdated: () => void;
}) {
  const { t } = useTranslation("agent");
  const ability = useAbility();
  const [input, setInput] = useState("");
  const [transport] = useState(
    () =>
      new DefaultChatTransport<AgentMessage>({
        api: "/api/agent/chat",
        credentials: "include",
        headers: { "x-workspace": workspaceSlug },
        prepareSendMessagesRequest: ({ id, messages, trigger }) => {
          const last = messages.at(-1);
          const message = last?.parts
            .flatMap((part) => (part.type === "text" ? [part.text] : []))
            .join("\n");
          return {
            body: {
              id,
              trigger,
              memory: { thread: threadId },
              messages: last
                ? [
                    {
                      id: last.id,
                      role: last.role,
                      parts: [{ type: "text", text: message }],
                    },
                  ]
                : [],
            },
          };
        },
      }),
  );
  const { messages, setMessages, sendMessage, status, error, stop } = useChat({
    id: threadId,
    messages: history.messages,
    onFinish: onThreadUpdated,
    transport,
  });
  const [historyPage, setHistoryPage] = useState(0);
  const [hasOlder, setHasOlder] = useState(history.hasMore);
  const [olderStatus, setOlderStatus] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const pending = status === "submitted" || status === "streaming";

  useEffect(() => () => void stop(), [stop]);

  async function loadOlder() {
    setOlderStatus("loading");
    try {
      const page = historyPage + 1;
      const result = await requestAgent<AgentHistory>(
        workspaceSlug,
        `/threads/${encodeURIComponent(threadId)}/messages?page=${page}`,
      );
      setMessages((current) => {
        const existing = new Set(current.map(({ id }) => id));
        return [
          ...result.messages.filter(({ id }) => !existing.has(id)),
          ...current,
        ];
      });
      setHistoryPage(page);
      setHasOlder(result.hasMore);
      setOlderStatus("idle");
    } catch {
      setOlderStatus("error");
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || pending) return;
    setInput("");
    void sendMessage({ text });
  }

  return (
    <div className="max-w-2xl space-y-5">
      {hasOlder && (
        <Button
          variant="outline"
          disabled={pending || olderStatus === "loading"}
          onClick={() => void loadOlder()}
        >
          {t("load_older_messages")}
        </Button>
      )}
      {olderStatus === "error" && (
        <p role="alert">{t("load_history_failed")}</p>
      )}
      {messages.length > 0 && (
        <div className="h-[min(50dvh,32rem)] overflow-hidden rounded-lg border">
          <MessageScrollerProvider autoScroll defaultScrollPosition="end">
            <MessageScroller>
              <MessageScrollerViewport>
                <MessageScrollerContent
                  role="log"
                  aria-label={t("conversation")}
                  className="m-4"
                >
                  {messages.map((message) => {
                    const isUser = message.role === "user";
                    const align = isUser ? "end" : "start";
                    return (
                      <MessageScrollerItem
                        key={message.id}
                        messageId={message.id}
                        scrollAnchor={isUser}
                      >
                        <Message align={align}>
                          <MessageContent>
                            <Bubble
                              align={align}
                              variant={isUser ? "muted" : "ghost"}
                            >
                              <BubbleContent>
                                <div className="space-y-2">
                                  {message.parts.map((part, index) => {
                                    if (part.type === "text") {
                                      return (
                                        <p
                                          key={index}
                                          className="wrap-break-word whitespace-pre-wrap"
                                        >
                                          {part.text}
                                        </p>
                                      );
                                    }
                                    if (part.type === "data-issue-created") {
                                      return ability.can("read", "Issue") ? (
                                        <Link
                                          key={part.data.id}
                                          to="/workspaces/$workspaceSlug/issues/$issueId"
                                          params={{
                                            workspaceSlug,
                                            issueId: part.data.id,
                                          }}
                                          className="font-medium underline"
                                        >
                                          {t("issue_created", part.data)}
                                        </Link>
                                      ) : (
                                        <p
                                          key={part.data.id}
                                          className="font-medium"
                                        >
                                          {t("issue_created", part.data)}
                                        </p>
                                      );
                                    }
                                    if (part.type === "data-project-created") {
                                      return ability.can("read", "Project") ? (
                                        <Link
                                          key={part.data.id}
                                          to="/workspaces/$workspaceSlug/projects/$projectId"
                                          params={{
                                            workspaceSlug,
                                            projectId: part.data.id,
                                          }}
                                          className="font-medium underline"
                                        >
                                          {t("project_created", part.data)}
                                        </Link>
                                      ) : (
                                        <p
                                          key={part.data.id}
                                          className="font-medium"
                                        >
                                          {t("project_created", part.data)}
                                        </p>
                                      );
                                    }
                                    return null;
                                  })}
                                </div>
                              </BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton aria-label={t("scroll_to_latest")} />
            </MessageScroller>
          </MessageScrollerProvider>
        </div>
      )}
      {error && <p role="alert">{t("request_failed")}</p>}
      <form onSubmit={send} className="space-y-3">
        <Textarea
          label={t("message")}
          value={input}
          maxLength={4000}
          onChange={(event) => setInput(event.target.value)}
          placeholder={t("message_example")}
          rows={3}
          required
        />
        <Button type="submit" disabled={pending || !input.trim()}>
          {pending ? t("sending") : t("send")}
        </Button>
      </form>
    </div>
  );
}
