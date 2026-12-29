"use client";

import { useChat } from "@ai-sdk/react";
import { Popover } from "@base-ui/react/popover";
import { withAIBatch } from "@platejs/ai";
import { AIChatPlugin, AIPlugin } from "@platejs/ai/react";
import { DefaultChatTransport } from "ai";
import { Sparkles } from "lucide-react";
import { KEYS, RangeApi, createSlateEditor } from "platejs";
import {
  useEditorPlugin,
  useEditorSelector,
  usePluginOption,
} from "platejs/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import type { MarkdownEditorProps, WritingAction } from "./index.js";

export const writingPlugins = [
  AIPlugin,
  // Only explicit selection actions start a request. Keep Space as ordinary input.
  AIChatPlugin.configure({ options: { trigger: [] } }),
];

const styles = tv({
  slots: {
    layer: "isolate z-50",
    popup:
      "max-h-[min(20rem,var(--available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-popover p-1 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
    tools: "flex items-center gap-1",
    preview: "w-80 space-y-2 p-2",
    text: "max-h-40 overflow-auto whitespace-pre-wrap wrap-anywhere",
    actions: "flex justify-end gap-1",
  },
})();

type Preview = {
  action: WritingAction;
  source: string;
};

type Suggest = NonNullable<MarkdownEditorProps["onSuggest"]>;

export function WritingMenu({ suggest }: { suggest: Suggest }) {
  const { editor, api, setOptions } = useEditorPlugin(AIChatPlugin);
  const selection = useEditorSelector((e) => e.selection, []);
  const open = usePluginOption(AIChatPlugin, "open");
  const range = usePluginOption(AIChatPlugin, "chatSelection");

  useEffect(() => {
    if (!selection || RangeApi.isCollapsed(selection)) return;
    const index = selection.anchor.path[0];
    const block = editor.children[index];
    if (
      index !== selection.focus.path[0] ||
      !block ||
      block.type === KEYS.codeBlock ||
      block.type === KEYS.table ||
      !editor.api.string(selection).trim()
    )
      return;
    api.aiChat.show();
    setOptions({ mode: "chat", chatSelection: selection });
    return () => {
      if (editor.getOption(AIChatPlugin, "open"))
        api.aiChat.hide({ focus: false, undo: false });
    };
  }, [api, editor, selection, setOptions]);

  if (!open || !range || range !== selection) return null;
  const anchor = editor.api.toDOMRange(range);
  if (!anchor) return null;
  return <WritingPopover anchor={anchor} suggest={suggest} />;
}

// Each popover owns one chat. Bind the current callback when the user chooses an action.
function createWritingTransport() {
  let request: ((signal: AbortSignal) => Promise<Response>) | undefined;
  return {
    transport: new DefaultChatTransport({
      fetch: (_, init) => {
        if (!request || !init?.signal) throw new Error("No active suggestion");
        return request(init.signal);
      },
    }),
    prepare(suggest: Suggest, action: WritingAction, source: string) {
      request = (signal) => suggest(action, source, signal);
    },
  };
}

function WritingPopover({
  anchor,
  suggest,
}: {
  anchor: Range;
  suggest: Suggest;
}) {
  const { t } = useTranslation("thread-ui");
  const { editor, api, tf, getOption } = useEditorPlugin(AIChatPlugin);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [complete, setComplete] = useState(false);
  const [{ transport, prepare }] = useState(createWritingTransport);
  const { messages, status, sendMessage, setMessages } = useChat({
    transport,
    onFinish: ({ isAbort, isDisconnect, isError, finishReason }) => {
      setComplete(
        !isAbort && !isDisconnect && !isError && finishReason === "stop",
      );
    },
  });
  const message = messages.at(-1);
  const text =
    message?.role === "assistant"
      ? message.parts
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("")
      : "";
  const pending = status === "submitted" || status === "streaming";
  const ready = complete && status === "ready" && !!text.trim();

  function close() {
    api.aiChat.hide({ focus: false, undo: false });
  }

  function generate(action: WritingAction) {
    const range = getOption("chatSelection");
    if (!range || pending) return;
    const source = editor.api.string(range);
    prepare(suggest, action, source);
    setComplete(false);
    setPreview({ action, source });
    setMessages([]);
    void sendMessage({ text: source });
  }

  function apply() {
    const range = getOption("chatSelection");
    if (
      !range ||
      !preview ||
      !ready ||
      editor.api.string(range) !== preview.source
    )
      return;
    const append = preview.action === "CONTINUE";
    const space = append && /[a-z0-9.!?]$/i.test(preview.source) ? " " : "";
    // Apply only the plain text from the completed stream. Never interpret generated links or Markdown as document nodes.
    const result = createSlateEditor({
      value: [{ type: KEYS.p, children: [{ text: space + text }] }],
    });
    editor.tf.select(append ? RangeApi.end(range) : range);
    withAIBatch(editor, () => tf.aiChat.replaceSelection(result), {
      split: true,
    });
  }

  return (
    <Popover.Root
      open
      modal={false}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          align="start"
          anchor={anchor}
          className={styles.layer()}
          side="top"
          sideOffset={6}
        >
          <Popover.Popup
            aria-label={t("markdownEditor.commands", "Editor commands")}
            className={styles.popup()}
            finalFocus={false}
            initialFocus={false}
            onMouseDown={(e) => e.preventDefault()}
          >
            {preview ? (
              <div className={styles.preview()}>
                <p className={styles.text()} role="status">
                  {pending || ready
                    ? text || t("markdownEditor.generating", "Writing…")
                    : t(
                        "markdownEditor.failed",
                        "Could not generate a suggestion.",
                      )}
                </p>
                <div className={styles.actions()}>
                  <Button
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={close}
                  >
                    {t("markdownEditor.cancel", "Cancel")}
                  </Button>
                  {!pending && (
                    <Button
                      size="sm"
                      type="button"
                      variant="ghost"
                      onClick={() => void generate(preview.action)}
                    >
                      {t("markdownEditor.retry", "Try again")}
                    </Button>
                  )}
                  {ready && (
                    <Button size="sm" type="button" onClick={apply}>
                      {t("markdownEditor.apply", "Apply")}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className={styles.tools()}>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => void generate("POLISH")}
                >
                  <Sparkles aria-hidden />
                  {t("markdownEditor.polish", "Polish")}
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => void generate("REWRITE")}
                >
                  {t("markdownEditor.rewrite", "Rewrite")}
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  onClick={() => void generate("CONTINUE")}
                >
                  {t("markdownEditor.continue", "Continue")}
                </Button>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
