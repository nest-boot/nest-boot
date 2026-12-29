"use client";

import { MarkdownPlugin } from "@platejs/markdown";
import { SlashPlugin } from "@platejs/slash-command/react";
import { KEYS } from "platejs";
import { Plate, PlateContent, usePlateEditor } from "platejs/react";
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { DndProvider } from "react-dnd";
import { TouchBackend } from "react-dnd-touch-backend";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { blockPlugin, moveBlock } from "./blocks.js";
import { EditorFeatures } from "./features.js";
import { slashPlugins } from "./slash-command.js";
import { WritingMenu, writingPlugins } from "./writing-menu.js";
import { imageInsertion } from "./insert-images.js";
import { plugins } from "./plugins.js";
import type { MarkdownEditorProps } from "./index.js";

const editorStyles = tv({
  slots: {
    root: "min-w-0 data-[disabled=true]:opacity-50",
    content: [
      "w-full min-w-0 cursor-text text-base leading-6 wrap-anywhere outline-none md:text-sm md:leading-6",
      "[&_:is(h1,h2,h3,h4,h5,h6)]:mb-1 [&>:is(h1,h2,h3,h4,h5,h6):not(:first-child)]:mt-3 [&>[data-block-id]:not(:first-child):has(:is(h1,h2,h3,h4,h5,h6))]:mt-3 [&_:is(blockquote,pre,.slate-table)]:my-2",
      "[&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_blockquote]:border-s-2 [&_blockquote]:ps-3 [&_blockquote]:text-muted-foreground",
      "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:text-sm [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
      "[&_table]:w-full [&_th]:bg-muted [&_:is(td,th)]:min-w-20 [&_:is(td,th)]:border [&_:is(td,th)]:px-2 [&_:is(td,th)]:py-1 [&_:is(td,th)]:text-start",
    ],
  },
});

type Props = Omit<MarkdownEditorProps, "name" | "className">;

export default function Editor({
  value,
  onValueChange,
  disabled,
  contentClassName,
  dnd = true,
  slashCommand = true,
  readOnly,
  placeholder,
  label,
  onFiles,
  imageAccept,
  dropZoneRef,
  onSuggest,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: Props) {
  const { t } = useTranslation("thread-ui");
  const styles = editorStyles();
  const locked = disabled || readOnly;
  const current = useRef(value);
  const editor = usePlateEditor({
    plugins: [...plugins, blockPlugin, ...slashPlugins, ...writingPlugins],
    value: (e) => e.getApi(MarkdownPlugin).markdown.deserialize(value),
  });
  const markdown = editor.getApi(MarkdownPlugin).markdown;
  const root = useRef<HTMLDivElement>(null);
  const receiveDrop = useEffectEvent((event: DragEvent) => {
    if (locked || !onFiles || !event.dataTransfer?.files.length) return;
    const at =
      event.target instanceof Element &&
      event.target.closest("[data-slate-editor]")
        ? editor.api.findEventRange(event)
        : null;
    onFiles(
      Array.from(event.dataTransfer.files),
      imageInsertion(editor, at ?? null),
    );
  });

  const canDrop = !locked && !!onFiles;
  useEffect(() => {
    const zone = dropZoneRef?.current ?? root.current;
    if (!zone) return;
    const clear = () => zone.removeAttribute("data-file-drop");
    const track = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      if (event.type === "drop") {
        event.stopPropagation();
        clear();
        receiveDrop(event);
      } else if (!canDrop) event.dataTransfer.dropEffect = "none";
      else if (!zone.hasAttribute("data-file-drop"))
        zone.setAttribute("data-file-drop", "");
    };
    const leave = (event: DragEvent) => {
      if (
        event.relatedTarget instanceof Node &&
        zone.contains(event.relatedTarget)
      )
        return;
      clear();
    };
    zone.addEventListener("dragover", track);
    zone.addEventListener("dragleave", leave);
    zone.addEventListener("drop", track, true);
    return () => {
      clear();
      zone.removeEventListener("dragover", track);
      zone.removeEventListener("dragleave", leave);
      zone.removeEventListener("drop", track, true);
    };
  }, [dropZoneRef, canDrop]);

  const picker = useRef<HTMLInputElement>(null);
  const pickAt = useRef(editor.selection);
  useLayoutEffect(() => {
    editor.setOption(SlashPlugin, "trigger", slashCommand ? "/" : []);
  }, [editor, slashCommand]);
  const pickImage = onFiles
    ? () => {
        pickAt.current = editor.selection;
        picker.current?.click();
      }
    : undefined;
  const resetNodes = useRef(editor.children);

  // Keep local selections and undo history intact on ordinary controlled updates.
  useLayoutEffect(() => {
    if (current.current === value) return;
    current.current = value;
    editor.tf.deselect();
    editor.tf.withoutSaving(() => {
      editor.tf.reset();
      if (value) editor.tf.setValue(markdown.deserialize(value));
    });
    resetNodes.current = editor.children;
  }, [editor, markdown, value]);

  return (
    <Plate
      editor={editor}
      readOnly={locked}
      onValueChange={({ value: nodes }) => {
        if (nodes === resetNodes.current) return;
        // Plate's temporary slash input is UI, not part of the Markdown draft.
        if (editor.api.some({ at: [], match: { type: KEYS.slashInput } }))
          return;
        const next = markdown
          .serialize()
          .replace(/\n$/, "")
          .replace(/^(?:\u200B\n\n)+(?=!\[)|(?:\n\n\u200B)+$|^\u200B$/g, "");
        if (next === current.current) return;
        current.current = next;
        onValueChange(next);
      }}
    >
      <div
        ref={root}
        className={styles.root()}
        data-disabled={disabled}
        data-slot="markdown-editor"
        onPasteCapture={(e) => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          e.stopPropagation();
          const dom = window.getSelection();
          const at =
            dom?.rangeCount && e.currentTarget.contains(dom.anchorNode)
              ? editor.api.toSlateRange(dom, {
                  exactMatch: false,
                  suppressThrow: true,
                })
              : null;
          if (!locked)
            onFiles?.(
              Array.from(e.clipboardData.files),
              imageInsertion(editor, at ?? editor.selection),
            );
        }}
      >
        {onFiles && (
          <input
            ref={picker}
            hidden
            multiple
            accept={imageAccept ?? "image/*"}
            disabled={locked}
            type="file"
            onChange={({ currentTarget }) => {
              const files = Array.from(currentTarget.files ?? []);
              currentTarget.value = "";
              if (files.length)
                onFiles(
                  files,
                  imageInsertion(editor, pickAt.current ?? editor.selection),
                );
            }}
          />
        )}
        <EditorFeatures
          value={{
            dnd: dnd && !locked,
            slashCommand: slashCommand && !locked,
            pickImage,
          }}
        >
          <DndProvider
            backend={TouchBackend}
            options={{ enableMouseEvents: true, touchSlop: 4 }}
          >
            <PlateContent
              aria-describedby={describedBy}
              aria-invalid={invalid}
              aria-label={label ?? t("markdownEditor.label", "Markdown editor")}
              aria-multiline="true"
              aria-readonly={locked}
              className={styles.content({ className: contentClassName })}
              disabled={disabled}
              placeholder={placeholder}
              role="textbox"
              tabIndex={disabled ? -1 : 0}
              onKeyDownCapture={(event) => {
                if (
                  !locked &&
                  dnd &&
                  event.altKey &&
                  event.shiftKey &&
                  editor.selection &&
                  editor.api.isFocused()
                )
                  moveBlock(editor, event, editor.selection.anchor.path[0]);
              }}
            />
          </DndProvider>
        </EditorFeatures>
        {!locked && onSuggest && <WritingMenu suggest={onSuggest} />}
      </div>
    </Plate>
  );
}
