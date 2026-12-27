import { useApolloClient } from "@apollo/client/react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { v7 as uuidv7 } from "uuid";

import { Link } from "@/components/link";
import { Button } from "@/components/thread-ui/button";
import { Textarea } from "@/components/thread-ui/textarea";
import { Bubble, BubbleContent } from "@/components/thread-ui/bubble/index.js";
import {
  Message,
  MessageContent,
} from "@/components/thread-ui/message/index.js";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/thread-ui/message-scroller/index.js";
import { useAbility } from "@/contexts/ability-context";
import {
  agentConversationHistory,
  agentRequestContext,
  toAgentHistory,
} from "./agent-operations";

import type { AgentHistory, AgentMessage } from "./agent-operations";
import type { FormEvent } from "react";

export function WorkspaceChat({
  workspaceSlug,
  conversationId,
  history,
  onConversationUpdated,
}: {
  workspaceSlug: string;
  conversationId: string;
  history: AgentHistory;
  onConversationUpdated: () => void;
}) {
  const { t } = useTranslation("agent");
  const ability = useAbility();
  const client = useApolloClient();
  const [input, setInput] = useState("");
  const [transport] = useState(
    () =>
      new DefaultChatTransport<AgentMessage>({
        api: "/agent/chat",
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
              memory: { thread: conversationId },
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
    id: conversationId,
    generateId: () => uuidv7(),
    messages: history.messages,
    onFinish: onConversationUpdated,
    transport,
  });
  const [pageInfo, setPageInfo] = useState(history.pageInfo);
  const olderCursor = pageInfo.hasPreviousPage ? pageInfo.startCursor : null;
  const [olderStatus, setOlderStatus] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const pending = status === "submitted" || status === "streaming";

  useEffect(() => () => void stop(), [stop]);

  async function loadOlder() {
    if (!olderCursor) return;
    setOlderStatus("loading");
    try {
      const { data } = await client.query({
        query: agentConversationHistory,
        variables: { id: conversationId, before: olderCursor },
        context: agentRequestContext(workspaceSlug),
        fetchPolicy: "no-cache",
      });
      const olderHistory = data?.agentConversation?.messages;
      if (!olderHistory) {
        setOlderStatus("error");
        return;
      }
      const result = toAgentHistory(olderHistory);
      setMessages((current) => {
        const existing = new Set(current.map(({ id }) => id));
        return [
          ...result.messages.filter(({ id }) => !existing.has(id)),
          ...current,
        ];
      });
      setPageInfo(result.pageInfo);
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
      {olderCursor && (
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
        <div className="h-[min(50dvh,32rem)] overflow-hidden">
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
