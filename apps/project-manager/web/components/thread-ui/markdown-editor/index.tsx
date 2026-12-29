"use client";

import { Suspense, lazy } from "react";
import { tv } from "tailwind-variants";
import type { AriaAttributes, RefObject } from "react";

const Editor = lazy(() => import("./editor.js"));
const editorStyles = tv({
  slots: { root: "min-w-0", content: "min-h-16" },
});

export type WritingAction = "CONTINUE" | "POLISH" | "REWRITE";
export type InsertImages = (
  images: Array<{ url: string; filename: string }>,
) => void;

export interface MarkdownEditorProps extends Pick<
  AriaAttributes,
  "aria-invalid" | "aria-describedby"
> {
  value: string;
  onValueChange: (markdown: string) => void;
  name?: string;
  /** Accessible name for the editing surface. */
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  /** Enable block handles and keyboard reordering. Defaults to true. */
  dnd?: boolean;
  /** Enable the slash menu in empty paragraphs. Defaults to true. */
  slashCommand?: boolean;
  className?: string;
  contentClassName?: string;
  /** The caller uploads the files, then inserts ready images at the original selection. */
  onFiles?: (files: Array<File>, insert: InsertImages) => void;
  imageAccept?: string;
  /** Extend file drops to a surrounding writing area. Drops outside the text append. */
  dropZoneRef?: RefObject<HTMLElement | null>;
  /** Return an AI SDK UI message stream response for the selected passage. */
  onSuggest?: (
    action: WritingAction,
    text: string,
    signal: AbortSignal,
  ) => Promise<Response>;
}

export function MarkdownEditor({
  className,
  name,
  contentClassName,
  ...props
}: MarkdownEditorProps) {
  const styles = editorStyles();
  const content = styles.content({ className: contentClassName });
  return (
    <div className={styles.root({ className })}>
      {name && (
        <input
          disabled={props.disabled}
          name={name}
          type="hidden"
          value={props.value}
        />
      )}
      <Suspense fallback={<div aria-busy="true" className={content} />}>
        <Editor {...props} contentClassName={content} />
      </Suspense>
    </div>
  );
}
